import { a, defineData, type ClientSchema } from "@aws-amplify/backend";
import { api } from "../functions/resource";
const mutation = () =>
  a
    .mutation()
    .arguments({ input: a.json().required() })
    .returns(a.json())
    .authorization((allow) => [allow.authenticated()])
    .handler(a.handler.function(api));
const query = () =>
  a
    .query()
    .arguments({ input: a.json().required() })
    .returns(a.json())
    .authorization((allow) => [allow.authenticated()])
    .handler(a.handler.function(api));
// Capability-token operations for signed-out visitors (shared recipes and
// the cook's voice-answer page). The API resolves and checks every token.
// Signed-in visitors call with Identity Pool credentials too, so a family
// member who opens a link while signed in is not refused.
const guestQuery = () =>
  a
    .query()
    .arguments({ input: a.json().required() })
    .returns(a.json())
    .authorization((allow) => [
      allow.guest(),
      allow.authenticated("identityPool"),
    ])
    .handler(a.handler.function(api));
const guestMutation = () =>
  a
    .mutation()
    .arguments({ input: a.json().required() })
    .returns(a.json())
    .authorization((allow) => [
      allow.guest(),
      allow.authenticated("identityPool"),
    ])
    .handler(a.handler.function(api));
const schema = a.schema({
  Recipe: a
    .model({
      familyId: a.string(),
      cookId: a.string(),
      owner: a.string().required(),
      title: a.string().required(),
      cookName: a.string(),
      cookRelation: a.string(),
      languages: a.string().array(),
      status: a.string(),
      failureReason: a.string(),
      videoKey: a.string(),
      durationSec: a.float(),
      heroFrameKey: a.string(),
      executionArn: a.string(),
      doc: a.json(),
      consentAt: a.datetime(),
      createdAt: a.datetime().required(),
    })
    .secondaryIndexes((i) => [
      i("familyId").sortKeys(["createdAt"]).name("byFamily"),
      i("owner").sortKeys(["createdAt"]).name("byOwner"),
    ])
    .disableOperations(["queries", "mutations", "subscriptions"])
    .authorization((allow) => [allow.group("notebook-service").to(["read"])]),
  listFamilies: query(),
  getFamily: query(),
  recipeHistory: query(),
  getMediaUrls: query(),
  createFamily: mutation(),
  createInvite: mutation(),
  acceptInvite: mutation(),
  revokeInvite: mutation(),
  changeMember: mutation(),
  addCook: mutation(),
  assignFamily: mutation(),
  beginUpload: mutation(),
  resumeUpload: mutation(),
  finishUpload: mutation(),
  startProcessing: mutation(),
  editRecipe: mutation(),
  createShareLink: mutation(),
  revokeShareLink: mutation(),
  removeRecipe: mutation(),
  shelf: query(),
  exportRecipe: query(),
  getProfile: query(),
  saveProfile: mutation(),
  eraseAccount: mutation(),
  openRecipe: query(),
  pipelineStatus: query(),
  createAnswerLink: mutation(),
  revokeAnswerLink: mutation(),
  askRecipe: mutation(),
  addQuestion: mutation(),
  dropVideo: mutation(),
  saveKit: mutation(),
  speak: query(),
  getConsent: query(),
  getDictionary: query(),
  listReports: query(),
  resolveReport: mutation(),
  getSharedRecipe: guestQuery(),
  getAnswerQuestions: guestQuery(),
  answerStatus: guestQuery(),
  beginAnswer: guestMutation(),
  submitAnswer: guestMutation(),
  reportPage: guestMutation(),
});
export type Schema = ClientSchema<typeof schema>;
export const data = defineData({
  schema,
  authorizationModes: { defaultAuthorizationMode: "userPool" },
});
