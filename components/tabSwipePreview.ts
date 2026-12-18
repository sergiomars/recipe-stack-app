// In-memory preview of the last rendered view, not another route render or request.
// Copy display structure only: no active controls, resource URLs, IDs or inline code.
const displayTags = new Set(
  "main article section header footer div h1 h2 h3 h4 h5 p ul ol li dl dt dd span strong b em i small time br hr table caption thead tbody tr th td a button label img picture".split(" "),
);
const overviewTitles: Record<string, string> = {
  "/": "Start", "/recipes": "Alle Rezepte", "/stack": "Deine Menüs",
  "/shopping": "Einkaufsliste", "/lists": "Listen", "/calendar": "Kalender",
};

export function snapshotTab(page: HTMLElement): HTMLElement | null {
  const main = page.querySelector("main");
  if (!main || !main.querySelector("h1, h2")) return null;
  let budget = 320;

  function copy(node: Node): Node | null {
    if (--budget < 0) return null;
    if (node.nodeType === Node.TEXT_NODE) return document.createTextNode(node.textContent ?? "");
    if (!(node instanceof HTMLElement) || node.hidden || node.matches("[aria-modal='true'], [role='alertdialog']")) return null;
    const tag = node.localName;
    if (!displayTags.has(tag)) return null;
    const duplicate = document.createElement(["a", "button", "label", "img", "picture"].includes(tag) ? "span" : tag);
    duplicate.className = node.className;
    if (tag === "img") duplicate.dataset.swipePhotoPlaceholder = "";
    for (const child of node.childNodes) {
      if (budget <= 0) break;
      const visual = copy(child);
      if (visual) duplicate.appendChild(visual);
    }
    return duplicate;
  }

  return copy(main) as HTMLElement | null;
}

export function tabPreview(snapshot: HTMLElement | undefined, href: string, label: string) {
  // The inert preview pane is the only consumer; reuse this detached node.
  if (snapshot) return snapshot;
  const main = document.createElement("div");
  main.className = "container";
  const title = document.createElement("h1");
  title.textContent = overviewTitles[href] ?? label;
  main.append(title);
  for (let i = 0; i < 3; i++) {
    const placeholder = document.createElement("div");
    placeholder.dataset.swipeSkeleton = "";
    main.append(placeholder);
  }
  return main;
}
