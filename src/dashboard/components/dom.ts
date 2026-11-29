/**
 * Minimal DOM-building helpers. No innerHTML is used anywhere in the
 * dashboard: every node is created explicitly, so AI-generated content
 * (file names, file contents) can never be interpreted as markup.
 */

export type Child = Node | string | number | null | undefined | false | Child[];

export interface Props {
  class?: string;
  id?: string;
  title?: string;
  text?: string;
  type?: string;
  value?: string;
  disabled?: boolean;
  checked?: boolean;
  hidden?: boolean;
  attrs?: Record<string, string | number | boolean | undefined>;
  dataset?: Record<string, string>;
  on?: Partial<{ [K in keyof HTMLElementEventMap]: (ev: HTMLElementEventMap[K]) => void }>;
  onClick?: (ev: MouseEvent) => void;
}

export function append(parent: Node, ...children: Child[]): void {
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    if (Array.isArray(c)) append(parent, ...c);
    else if (c instanceof Node) parent.appendChild(c);
    else parent.appendChild(document.createTextNode(String(c)));
  }
}

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (props.class) el.className = props.class;
  if (props.id) el.id = props.id;
  if (props.title) el.title = props.title;
  if (props.text !== undefined) el.textContent = props.text;
  if (props.hidden) el.hidden = true;
  if (props.type !== undefined) el.setAttribute("type", props.type);
  if (props.value !== undefined) (el as unknown as { value: string }).value = props.value;
  if (props.disabled !== undefined) (el as unknown as { disabled: boolean }).disabled = props.disabled;
  if (props.checked !== undefined) (el as unknown as { checked: boolean }).checked = props.checked;
  if (props.attrs) {
    for (const [k, v] of Object.entries(props.attrs)) {
      if (v === undefined || v === false) continue;
      el.setAttribute(k, v === true ? "" : String(v));
    }
  }
  if (props.dataset) Object.assign(el.dataset, props.dataset);
  if (props.onClick) el.addEventListener("click", props.onClick as EventListener);
  if (props.on) {
    for (const [ev, fn] of Object.entries(props.on)) el.addEventListener(ev, fn as EventListener);
  }
  append(el, ...children);
  return el;
}

export function clear(el: Element): void {
  while (el.firstChild) el.removeChild(el.firstChild);
}

export function replace(el: Element, ...children: Child[]): void {
  clear(el);
  append(el, ...children);
}

// ---------------------------------------------------------------------------
// Icons (original 24×24 stroke icons)
// ---------------------------------------------------------------------------

const circle = (cx: number, cy: number, r: number) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;

const ICONS = {
  branch: ["M6 3v12", circle(6, 18, 3), circle(18, 6, 3), "M18 9a9 9 0 0 1-9 9"],
  download: ["M12 3v12", "M7 10l5 5 5-5", "M5 21h14"],
  terminal: ["M4 17l6-6-6-6", "M12 19h8"],
  sliders: ["M4 21v-7", "M4 10V3", "M12 21v-9", "M12 8V3", "M20 21v-5", "M20 12V3", "M1 14h6", "M9 8h6", "M17 16h6"],
  refresh: ["M21 12a9 9 0 1 1-2.64-6.36L21 8", "M21 3v5h-5"],
  check: ["M20 6L9 17l-5-5"],
  x: ["M18 6L6 18", "M6 6l12 12"],
  alert: ["M12 3l10 18H2z", "M12 10v4", "M12 17.5v.5"],
  info: [circle(12, 12, 9), "M12 16v-5", "M12 8v.5"],
  folder: ["M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"],
  file: ["M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z", "M14 3v6h6"],
  play: ["M7 4l13 8-13 8z"],
  stop: ["M6 6h12v12H6z"],
  grid: ["M3 3h7v7H3z", "M14 3h7v7h-7z", "M14 14h7v7h-7z", "M3 14h7v7H3z"],
  chevronRight: ["M9 6l6 6-6 6"],
  chevronDown: ["M6 9l6 6 6-6"],
  loader: ["M12 3a9 9 0 1 0 9 9"],
  eye: ["M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z", circle(12, 12, 3)],
  trash: ["M4 7h16", "M9 7V4h6v3", "M6 7l1 13h10l1-13"],
  send: ["M22 2L11 13", "M22 2l-7 20-4-9-9-4z"],
  report: ["M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z", "M14 3v6h6", "M8 13h8", "M8 17h5"],
  shield: ["M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"],
} as const;

export type IconName = keyof typeof ICONS;

export function icon(name: IconName, size = 16, extraClass = ""): SVGSVGElement {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  if (extraClass) svg.setAttribute("class", extraClass);
  for (const d of ICONS[name]) {
    const p = document.createElementNS(ns, "path");
    p.setAttribute("d", d);
    svg.appendChild(p);
  }
  return svg;
}

export function button(
  label: Child,
  onClick: (ev: MouseEvent) => void,
  opts: { variant?: "primary" | "danger" | "ghost" | "default"; iconName?: IconName; title?: string; large?: boolean; disabled?: boolean } = {},
): HTMLButtonElement {
  const cls = ["btn"];
  if (opts.variant && opts.variant !== "default") cls.push(`btn-${opts.variant}`);
  if (opts.large) cls.push("btn-large");
  return h(
    "button",
    { class: cls.join(" "), type: "button", title: opts.title, disabled: opts.disabled, onClick },
    opts.iconName ? icon(opts.iconName) : null,
    label,
  );
}

export function toggle(checked: boolean, onChange: (value: boolean) => void, label: string): HTMLLabelElement {
  const input = h("input", { type: "checkbox", checked, attrs: { "aria-label": label } });
  input.addEventListener("change", () => onChange(input.checked));
  return h("label", { class: "switch", title: label }, input, h("span"));
}
