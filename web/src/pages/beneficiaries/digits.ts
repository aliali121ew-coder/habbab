/** Arabic keyboards type ٠-٩; the fields keep 0-9. */
export const toLatinDigits = (text: string) => text
  .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
  .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));

/** «مؤسسة أحباب الحسين الثقافية الخيرية» → «أحباب الحسين», for the narrow places. */
export const shortName = (name: string) =>
  name.replace(/^(مؤسسة|مؤسسه|جمعية|منظمة)\s+/, '').replace(/(\s+(الثقافية|الخيرية|الإنسانية|الاجتماعية))+$/, '') || name;
