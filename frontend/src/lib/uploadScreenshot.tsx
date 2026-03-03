const LAMBDA_URL = "https://f2nng6wntdprhta3arvlxaptom0ghrsg.lambda-url.eu-north-1.on.aws/";

export interface UploadResult {
  success: boolean;
  s3Key?: string;
  bucket?: string;
  fileName?: string;
  errors?: string[];
  error?: string;
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const base64 = (reader.result as string).split(",")[1];
      resolve(base64);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export async function uploadScreenshotToLambda(file: File): Promise<UploadResult> {
  const token = localStorage.getItem('access_token'); // ← get JWT

  if (!token) {
    return { success: false, error: "Not logged in. Please login first." };
  }

  const fileData = await fileToBase64(file);

  const res = await fetch(LAMBDA_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${token}`, // ← send JWT
    },
    body: JSON.stringify({
      fileName: file.name,
      contentType: file.type,
      fileData,
    }),
  });

  const data = await res.json();
  return data as UploadResult;
}

export async function uploadAllScreenshots(files: File[]): Promise<{
  s3Keys: string[];
  failures: { fileName: string; errors: string[] }[];
}> {
  const s3Keys: string[] = [];
  const failures: { fileName: string; errors: string[] }[] = [];

  for (const file of files) {
    const result = await uploadScreenshotToLambda(file);
    if (result.success && result.s3Key) {
      s3Keys.push(result.s3Key);
    } else {
      failures.push({
        fileName: file.name,
        errors: result.errors || [result.error || "Unknown error"],
      });
    }
  }

  return { s3Keys, failures };
}
