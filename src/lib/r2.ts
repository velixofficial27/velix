import { S3Client } from "@aws-sdk/client-s3";

export function getR2Client() {
  // Example: s3.us-west-004.backblazeb2.com (with or without https://)
  const host = process.env.B2_ENDPOINT?.trim()
    .replace(/^https?:\/\//, "")
    .replace(/\/+$/, "");
  const accessKeyId = process.env.B2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.B2_SECRET_ACCESS_KEY;
  const bucket = process.env.B2_BUCKET_NAME;
  if (!host || !accessKeyId || !secretAccessKey || !bucket) return null;

  // Backblaze B2 needs the region that appears inside the endpoint.
  const region = host.split(".")[1];

  return {
    bucket,
    client: new S3Client({
      region,
      endpoint: `https://${host}`,
      credentials: { accessKeyId, secretAccessKey },
      // Keeps presigned upload URLs free of checksum parameters that B2 may reject.
      requestChecksumCalculation: "WHEN_REQUIRED",
      responseChecksumValidation: "WHEN_REQUIRED",
    }),
  };
}
