import assert from "node:assert/strict";
import {
  BODY_REGION_DEFINITIONS,
  DEMO_PATIENTS,
  applyMedicalRecordAction,
  assessPatient,
  calculateSpecialtyMetrics,
  can,
  canAccessPatient,
  createDefaultState,
  createEmptyPatient,
  createEmptyUserDraft,
  createImageUploadEntry,
  createPatientCreateDraft,
  createRegistration,
  createVasiSnapshot,
  formatMedicalRecordText,
  getRecordQuality,
  mergeImportedRows,
  summarizeDirector
} from "../analysis.js";

const fixedNow = new Date("2026-06-22T00:00:00");

const highRiskPatient = createEmptyPatient(99);
highRiskPatient.tag = "初诊-高关注";
highRiskPatient.status = "待决策";
highRiskPatient.medicalRecord.presentIllness = "白斑近期扩大，患者担心费用和治疗周期，家属建议先观察。";
highRiskPatient.followUps = [];
highRiskPatient.treatmentPlans = [];
highRiskPatient.examReports = [];

const highRisk = assessPatient(highRiskPatient, fixedNow);
assert.equal(highRisk.riskLevel, "高风险");
assert.ok(highRisk.riskScore >= 70);
assert.ok(highRisk.conversionRate < 50);
assert.ok(highRisk.actionItems.some((item) => item.includes("检查")));

const stable = structuredClone(DEMO_PATIENTS[1]);
stable.treatmentPlans[0].nextVisit = "2026-06-25";
stable.followUps[0].date = "2026-06-20";
const stableAnalysis = assessPatient(stable, fixedNow);
assert.notEqual(stableAnalysis.riskLevel, "高风险");
assert.ok(stableAnalysis.conversionRate >= 45);
assert.ok(stableAnalysis.talkScript.includes("不替代医生判断"));

const merged = mergeImportedRows([], [
  {
    id: "CSV-TEST",
    nameAlias: "患者测试",
    age: "28",
    gender: "女",
    tag: "初诊-待评估",
    diagnosis: "白癜风待分型",
    treatment: "检查后制定疗程",
    nextVisit: "2026-06-30",
    followUp: "已解释检查必要性",
    concern: "担心费用"
  }
]);
assert.equal(merged.length, 1);
assert.equal(merged[0].id, "CSV-TEST");
assert.equal(merged[0].age, 28);
assert.equal(merged[0].treatmentPlans.length, 1);
assert.equal(merged[0].followUps.length, 1);

const state = createDefaultState();
const guide = state.users.find((user) => user.role === "guide");
const doctor = state.users.find((user) => user.role === "doctor");
const director = state.users.find((user) => user.role === "director");
const admin = state.users.find((user) => user.role === "admin");

assert.equal(state.sessionUserId, "");
assert.equal(state.loginSelectedUserId, "u-guide");
assert.equal(state.authSchemaVersion, 4);
assert.ok(state.roles.some((role) => role.id === "admin" && role.permissions.includes("*")));
assert.ok(state.roles.some((role) => role.id === "director" && role.permissions.includes("settings:view")));
assert.deepEqual(state.userPermissionDrafts, {});
assert.equal(state.newUserDraft.loginName, "账号001");
assert.equal(state.newUserDraft.role, "guide");
assert.equal(state.accountSearch, "");
assert.equal(state.roleSearch, "");
assert.equal(state.selectedRoleId, "guide");
assert.equal(state.selectedPermissionUserId, "u-guide");
assert.equal(state.showNewUserForm, false);
assert.equal(state.settingsSection, "users");
assert.equal(state.settingsMenuOpen, true);
assert.equal(state.drawerCollapsed, false);
assert.equal(state.showPatientCreateForm, false);
assert.equal(state.patientCreateDraft.nameAlias, "");
assert.equal(state.patientCreateDraft.tag, "初诊-待评估");
assert.equal(guide.loginName, "导医001");
assert.equal(can(guide, "registration:create"), true);
assert.equal(can(guide, "record:read"), false);
assert.equal(can(doctor, "specialty:write"), true);
assert.equal(can(doctor, "phototherapy:write"), true);
assert.equal(can(director, "specialty:view"), true);
assert.equal(can(director, "dashboard:view"), true);
assert.equal(can(director, "prescription:review"), true);
assert.equal(can(director, "registration:create"), true);
assert.equal(can(director, "settings:view"), true);
assert.ok(admin.moduleAccess.includes("settings"));
assert.ok(!guide.moduleAccess.includes("director"));
assert.equal(canAccessPatient(doctor, state.patients[0], "record"), true);
assert.equal(canAccessPatient(doctor, state.patients[1], "record"), false);
assert.equal(canAccessPatient(guide, state.patients[0], "record"), false);

const newUserDraft = createEmptyUserDraft(12);
assert.equal(newUserDraft.loginName, "账号012");
assert.equal(newUserDraft.name, "新账号12");
assert.deepEqual(newUserDraft.moduleAccess, ["guide", "patients"]);

const patientCreateDraft = createPatientCreateDraft({ nameAlias: "患者测试", departmentId: "dept-follow" });
assert.equal(patientCreateDraft.nameAlias, "患者测试");
assert.equal(patientCreateDraft.departmentId, "dept-follow");
assert.equal(patientCreateDraft.source, "门诊建档");

assert.equal(BODY_REGION_DEFINITIONS.length >= 7, true);
const specialtyMetrics = calculateSpecialtyMetrics(state.patients[0]);
assert.equal(specialtyMetrics.currentBsa, 4.8);
assert.equal(specialtyMetrics.currentVasi, 4.02);
assert.equal(specialtyMetrics.phototherapyCount, 2);
assert.equal(specialtyMetrics.latestDose, 200);
const snapshot = createVasiSnapshot(state.patients[0], doctor.id);
assert.equal(snapshot.bsaPercent, 4.8);
assert.equal(snapshot.vasiScore, 4.02);
assert.equal(snapshot.regionCount, 2);

const newSpecialtyPatient = createEmptyPatient(66);
assert.equal(newSpecialtyPatient.specialtyAssessment.bodyRegions.length, BODY_REGION_DEFINITIONS.length);
newSpecialtyPatient.specialtyAssessment.bodyRegions[0].active = true;
newSpecialtyPatient.specialtyAssessment.bodyRegions[0].affectedBsaPercent = "1.5%";
newSpecialtyPatient.specialtyAssessment.bodyRegions[0].depigmentationPercent = 50;
const newSpecialtyMetrics = calculateSpecialtyMetrics(newSpecialtyPatient);
assert.equal(newSpecialtyMetrics.currentBsa, 1.5);
assert.equal(newSpecialtyMetrics.currentVasi, 0.75);

const registration = createRegistration({
  patientId: state.patients[0].id,
  departmentId: "dept-initial",
  doctorUserId: doctor.id,
  guideUserId: guide.id,
  note: "测试挂号"
}, state.registrations.length);
assert.equal(registration.status, "候诊中");
assert.equal(registration.patientId, state.patients[0].id);
assert.ok(registration.queueNo.startsWith("A"));

const directorSummary = summarizeDirector(state);
assert.equal(directorSummary.totals.gross, 2140);
assert.equal(directorSummary.totals.net, 2140);
assert.ok(directorSummary.totals.prescriptionCount >= 2);
assert.ok(directorSummary.anomalies.some((item) => item.title === "处方待处理"));

const qualityPatient = structuredClone(state.patients[0]);
const quality = getRecordQuality(qualityPatient);
assert.equal(quality.status, "合格");
assert.equal(quality.missing.length, 0);

const draftPatient = createEmptyPatient(77);
const draftQuality = getRecordQuality(draftPatient);
assert.equal(draftQuality.status, "严重缺项");
assert.ok(draftQuality.missing.includes("主诉"));

applyMedicalRecordAction(qualityPatient, doctor.id, "submit");
assert.equal(qualityPatient.medicalRecord.emrStatus, "已提交");
applyMedicalRecordAction(qualityPatient, doctor.id, "sign");
assert.equal(qualityPatient.medicalRecord.emrStatus, "已签名");
assert.equal(qualityPatient.medicalRecord.signedBy, doctor.id);
applyMedicalRecordAction(qualityPatient, doctor.id, "archive");
assert.equal(qualityPatient.medicalRecord.emrStatus, "已归档");
assert.ok(qualityPatient.medicalRecord.versions.length >= 3);
applyMedicalRecordAction(qualityPatient, doctor.id, "revise", "复诊后补充修订");
assert.equal(qualityPatient.medicalRecord.emrStatus, "修订中");
assert.equal(qualityPatient.medicalRecord.version, 2);

const recordText = formatMedicalRecordText(qualityPatient, state);
assert.ok(recordText.includes("白癜风门诊电子病历"));
assert.ok(recordText.includes("白癜风专病评估"));
assert.ok(recordText.includes("量化评估"));
assert.ok(recordText.includes("光疗剂量"));
assert.ok(recordText.includes("医生签名"));

const uploadedPhoto = createImageUploadEntry({
  fileName: "face.jpg",
  dataUrl: "data:image/jpeg;base64,AAAA",
  bodySite: "面部",
  mode: "伍德灯",
  note: "初诊拍摄",
  uploadedBy: "u-doctor-he"
});
assert.equal(uploadedPhoto.source, "病历上传");
assert.equal(uploadedPhoto.fileName, "face.jpg");
assert.equal(uploadedPhoto.imageDataUrl.startsWith("data:image/jpeg"), true);
assert.equal(uploadedPhoto.bodySite, "面部");
assert.equal(uploadedPhoto.uploadedBy, "u-doctor-he");

console.log("analysis tests passed");
