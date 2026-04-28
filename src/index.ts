import * as core from '@actions/core';
import * as fs from 'fs';
import * as path from 'path';
import { Binary, EJSON } from 'bson';

async function run(): Promise<void> {
  const apiUrl = core.getInput('api_url', { required: true }).replace(/\/$/, '');
  const apiToken = core.getInput('api_token', { required: true });
  const appId = core.getInput('app_id', { required: true });
  const binaryPath = core.getInput('binary_path', { required: true });

  const resolvedPath = path.resolve(binaryPath);

  if (!fs.existsSync(resolvedPath)) {
    core.setFailed(`Binary file not found: ${resolvedPath}`);
    return;
  }

  core.info(`Reading WASM binary from: ${resolvedPath}`);
  const buffer = fs.readFileSync(resolvedPath);
  const binary = new Binary(buffer);

  const payload: Record<string, unknown> = {
    app: appId,
    binary,
  };

  const optionalJsonFields: Array<{ input: string; key: string }> = [
    { input: 'input_schema', key: 'inputSchema' },
    { input: 'input_ui_schema', key: 'inputUiSchema' },
    { input: 'output_vega_spec', key: 'outputVegaSpec' },
    { input: 'env_schema', key: 'envSchema' },
    { input: 'env_ui_schema', key: 'envUiSchema' },
  ];

  for (const { input, key } of optionalJsonFields) {
    const value = core.getInput(input);
    if (value) {
      try {
        payload[key] = JSON.parse(value);
      } catch {
        core.setFailed(`Invalid JSON for input "${input}": ${value}`);
        return;
      }
    }
  }

  const body = EJSON.stringify(payload);

  core.info(`Posting release to ${apiUrl}/action/release`);

  const response = await fetch(`${apiUrl}/action/release`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/ejson',
      'Authorization': `Bearer ${apiToken}`,
    },
    body,
  });

  const responseText = await response.text();

  if (!response.ok) {
    core.setFailed(`Release failed with status ${response.status}: ${responseText}`);
    return;
  }

  let release: Record<string, unknown>;
  try {
    release = JSON.parse(responseText);
  } catch {
    core.setFailed(`Failed to parse response: ${responseText}`);
    return;
  }

  const releaseId = String(release._id ?? release.id ?? '');
  core.setOutput('release_id', releaseId);
  core.info(`Release created successfully. ID: ${releaseId}`);
}

run().catch((error: Error) => {
  core.setFailed(error.message);
});
