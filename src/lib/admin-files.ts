import { DeleteObjectCommand } from "@aws-sdk/client-s3";
import { getR2Client } from "@/lib/r2";

export const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function deleteStoredObject(objectKey: string) {
  const r2 = getR2Client();
  if (!r2 || !objectKey) return;
  try {
    await r2.client.send(new DeleteObjectCommand({ Bucket: r2.bucket, Key: objectKey }));
  } catch {
    return;
  }
}
