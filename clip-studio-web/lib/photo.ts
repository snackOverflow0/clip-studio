// Profile photos: cropped to a square and shrunk in the browser, so any photo from a phone
// fits the 2 MB limit of the avatars bucket and loads quickly in lists. Drawing it again also
// drops hidden details such as where the photo was taken.

const SIZE = 512;

export async function squarePhoto(file: File): Promise<Blob> {
  let image: ImageBitmap;
  try {
    image = await createImageBitmap(file); // turns phone photos the right way up
  } catch {
    throw new Error("This photo can't be opened. Try a JPG or PNG.");
  }
  const side = Math.min(image.width, image.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = Math.min(SIZE, side);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff"; // behind see-through pictures, which JPEG can't store
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, canvas.width, canvas.height);
  image.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("This photo couldn't be prepared."))), "image/jpeg", 0.88));
}
