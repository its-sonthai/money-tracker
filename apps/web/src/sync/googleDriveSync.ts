import {
  CLOUD_VAULT_FILENAME,
  isValidCloudSnapshot,
  type CloudVaultSnapshot,
} from '@money-tracker/core';

const DRIVE_FILES_ENDPOINT = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD_ENDPOINT = 'https://www.googleapis.com/upload/drive/v3/files';

export interface DriveVaultFileInfo {
  id: string;
  name: string;
  modifiedTime?: string;
  size?: string;
}

export class DriveSyncError extends Error {
  readonly status: number;
  readonly isAuthExpired: boolean;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'DriveSyncError';
    this.status = status;
    this.isAuthExpired = status === 401 || status === 403;
  }
}

async function parseDriveError(res: Response): Promise<DriveSyncError> {
  let detail = `Google Drive API error (${res.status})`;
  try {
    const json = (await res.json()) as { error?: { message?: string } };
    if (json?.error?.message) {
      detail = json.error.message;
    }
  } catch {
    // fallback to HTTP status
  }
  return new DriveSyncError(detail, res.status);
}

/**
 * Searches the user's hidden Google Drive `appDataFolder` for `money-tracker-vault.json`.
 */
export async function findDriveVaultFile(
  accessToken: string
): Promise<DriveVaultFileInfo | null> {
  const query = encodeURIComponent(`name='${CLOUD_VAULT_FILENAME}' and trashed=false`);
  const url = `${DRIVE_FILES_ENDPOINT}?spaces=appDataFolder&q=${query}&fields=files(id,name,modifiedTime,size)&orderBy=modifiedTime%20desc&pageSize=1`;

  const res = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!res.ok) {
    throw await parseDriveError(res);
  }

  const data = (await res.json()) as { files?: DriveVaultFileInfo[] };
  return data.files && data.files.length > 0 ? data.files[0] : null;
}

/**
 * Downloads and validates the JSON vault snapshot from Google Drive `appDataFolder`.
 */
export async function downloadDriveVault(
  accessToken: string,
  fileId: string
): Promise<CloudVaultSnapshot> {
  const res = await fetch(`${DRIVE_FILES_ENDPOINT}/${encodeURIComponent(fileId)}?alt=media`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!res.ok) {
    throw await parseDriveError(res);
  }

  const parsed: unknown = await res.json();
  if (!isValidCloudSnapshot(parsed)) {
    throw new DriveSyncError('Cloud backup file has an invalid or unsupported format.', 422);
  }
  return parsed;
}

/**
 * Creates or updates `money-tracker-vault.json` inside the user's private Google Drive `appDataFolder`.
 */
export async function uploadDriveVault(
  accessToken: string,
  snapshot: CloudVaultSnapshot,
  existingFileId?: string
): Promise<{ fileId: string; modifiedTime: string }> {
  const payloadJson = JSON.stringify(snapshot);

  if (existingFileId) {
    const res = await fetch(
      `${DRIVE_UPLOAD_ENDPOINT}/${encodeURIComponent(existingFileId)}?uploadType=media&fields=id,modifiedTime`,
      {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json; charset=UTF-8',
        },
        body: payloadJson,
      }
    );

    if (res.ok) {
      const updated = (await res.json()) as { id: string; modifiedTime?: string };
      return {
        fileId: updated.id,
        modifiedTime: updated.modifiedTime ?? new Date().toISOString(),
      };
    }

    // If file was removed externally (404), fall through and recreate in appDataFolder
    if (res.status !== 404) {
      throw await parseDriveError(res);
    }
  }

  // Create new hidden vault file inside `appDataFolder` via multipart/related upload
  const boundary = `money_tracker_${Date.now().toString(36)}`;
  const metadata = JSON.stringify({
    name: CLOUD_VAULT_FILENAME,
    parents: ['appDataFolder'],
    mimeType: 'application/json',
  });

  const multipartBody = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    metadata,
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    payloadJson,
    `--${boundary}--`,
  ].join('\r\n');

  const res = await fetch(`${DRIVE_UPLOAD_ENDPOINT}?uploadType=multipart&fields=id,modifiedTime`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body: multipartBody,
  });

  if (!res.ok) {
    throw await parseDriveError(res);
  }

  const created = (await res.json()) as { id: string; modifiedTime?: string };
  return {
    fileId: created.id,
    modifiedTime: created.modifiedTime ?? new Date().toISOString(),
  };
}
