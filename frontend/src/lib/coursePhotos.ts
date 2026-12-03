export function coursePhotograph(title: string, category?: string) {
  const text = `${title} ${category || ""}`
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
  const photo = /postgres|sql|database/.test(text)
    ? "database"
    : /python|du lieu|data/.test(text)
      ? "sql-project"
      : /react/.test(text)
        ? "programming"
        : /figma|design|thiet ke/.test(text)
          ? "html-project"
          : /web|html|css|javascript/.test(text)
            ? "web"
            : "collaboration";
  return `/images/learning/${photo}.jpg`;
}
