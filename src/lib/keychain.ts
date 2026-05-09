import { invoke } from "@tauri-apps/api/core";

export async function getApiKey(): Promise<string | null> {
  return invoke<string | null>("get_api_key");
}

export async function setApiKey(key: string): Promise<void> {
  return invoke<void>("set_api_key", { key });
}

export async function deleteApiKey(): Promise<void> {
  return invoke<void>("delete_api_key");
}
