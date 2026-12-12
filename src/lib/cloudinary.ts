export function photoSrcset(url: string) {
  if (!url.startsWith('https://res.cloudinary.com/') || !url.includes('/image/upload/')) return undefined;
  return [480, 960, 1440].map((width) => {
    const rendition = url.replace(/\/image\/upload\/(?:f_auto,q_auto\/)?/, `/image/upload/f_auto,q_auto:best,c_limit,w_${width}/`);
    return `${rendition} ${width}w`;
  }).join(', ');
}
