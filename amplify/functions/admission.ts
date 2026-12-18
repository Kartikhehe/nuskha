import { GetParameterCommand, SSMClient } from "@aws-sdk/client-ssm";
const ssm = new SSMClient({});
let expiry = 0,
  paused = false;
export async function isPaused() {
  if (Date.now() >= expiry) {
    const response = await ssm.send(
      new GetParameterCommand({ Name: process.env.PAUSE_PARAMETER }),
    );
    if (!["true", "false"].includes(response.Parameter?.Value ?? ""))
      throw Error("Processing availability could not be confirmed.");
    paused = response.Parameter?.Value === "true";
    expiry = Date.now() + 60000;
  }
  return paused;
}
