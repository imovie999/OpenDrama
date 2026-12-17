export async function preparePanorama(source) {
  const response = await fetch(source);
  if (!response.ok) throw new Error('无法读取全景图片');
  const blob = await response.blob();
  const header = await blob.slice(0,6).text();
  const gif = header === 'GIF89a' || header === 'GIF87a';
  const image = new Image();
  image.crossOrigin = 'anonymous';
  const url = URL.createObjectURL(blob);
  image.src = url;
  try { await image.decode(); } finally { URL.revokeObjectURL(url); }
  if (Math.abs(image.naturalWidth / image.naturalHeight - 2) >= 0.04) throw new Error('请选择宽高比为 2:1 的等距柱状全景图');
  if (gif) {
    if (blob.size > 2249982) throw new Error('GIF 请控制在 2.25 MB 以内');
    return new Promise((resolve,reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('无法读取 GIF'));
      reader.readAsDataURL(blob.slice(0,blob.size,'image/gif'));
    });
  }
  const canvas = document.createElement('canvas');
  canvas.width = Math.min(2048,image.naturalWidth);
  canvas.height = Math.round(canvas.width / 2);
  canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
  const result = canvas.toDataURL('image/jpeg',0.85);
  if (result.length > 3000000) throw new Error('图片过大，请缩小后再试');
  return result;
}
