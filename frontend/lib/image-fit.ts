/**
 * Preserves prototype `fit()` JPEG resizer with URL.revokeObjectURL cleanup.
 * Resizes photo to 20–50 KB and signature to 10–20 KB for government portal specs.
 */
export async function fitImageToKbRange(
  file: File,
  minKb: number,
  maxKb: number,
): Promise<File | null> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error("Image load failed"));
      element.src = objectUrl;
    });

    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    for (const scale of [1, 0.8, 0.6, 1.3, 1.6, 0.45]) {
      const width = Math.min(Math.round(img.width * scale), 900);
      const height = Math.max(1, Math.round(img.height * (width / img.width)));
      canvas.width = width;
      canvas.height = height;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);

      for (const quality of [0.92, 0.82, 0.72, 0.62, 0.52, 0.42, 0.32]) {
        const blob = await new Promise<Blob | null>((res) =>
          canvas.toBlob(res, "image/jpeg", quality),
        );
        if (!blob) continue;
        const kb = blob.size / 1024;
        if (kb >= minKb && kb <= maxKb) {
          const baseName = file.name.replace(/\.[^.]+$/, "");
          return new File([blob], `${baseName}.jpg`, { type: "image/jpeg" });
        }
      }
    }
    return null;
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
