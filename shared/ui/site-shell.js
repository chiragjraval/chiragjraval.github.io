import { siteConfig } from "../config/site.js";

const shellStyles = `
  :host {
    --shell-sidebar-width: 14rem;
    --shell-topbar-height: 3rem;
    color: var(--fdl-color-text, #17324d);
    display: block;
    font-family: var(--fdl-font-family, "Segoe UI", Arial, sans-serif);
    min-height: 100dvh;
  }

  * {
    box-sizing: border-box;
  }

  .layout {
    background: var(--fdl-color-canvas, #f3f7fb);
    display: grid;
    grid-template-columns: var(--shell-sidebar-width) minmax(0, 1fr);
    grid-template-rows: auto minmax(0, 1fr);
    min-height: 100dvh;
  }

  @media (min-width: 761px) {
    :host,
    .layout {
      height: 100dvh;
      min-height: 100dvh;
      overflow: hidden;
    }
  }

  .topbar {
    align-items: center;
    background: var(--fdl-color-surface, #fff);
    border-bottom: 1px solid var(--fdl-color-border, #d7e2ec);
    display: flex;
    gap: 0.6rem;
    grid-column: 1 / -1;
    min-height: var(--shell-topbar-height);
    padding: 0.35rem 0.75rem;
    position: sticky;
    top: 0;
    z-index: 12;
  }

  .menu-button {
    align-items: center;
    background: transparent;
    border: 1px solid var(--fdl-color-border, #d7e2ec);
    border-radius: 0.35rem;
    color: var(--fdl-color-text, #17324d);
    cursor: pointer;
    display: inline-flex;
    justify-content: center;
    font: inherit;
    min-height: 2rem;
    min-width: 2rem;
    padding: 0.35rem;
  }

  .menu-button:hover {
    background: var(--fdl-color-canvas, #f3f7fb);
    border-color: var(--fdl-color-brand, #145da0);
  }

  .menu-icon {
    display: grid;
    gap: 3px;
    width: 0.95rem;
  }

  .menu-icon span {
    background: currentColor;
    height: 2px;
    width: 100%;
  }

  .topbar-brand {
    color: var(--fdl-color-text, #17324d);
    font-size: 0.88rem;
    font-weight: 700;
    min-width: 0;
    overflow: hidden;
    text-decoration: none;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .topbar-brand:hover {
    color: var(--fdl-color-brand-strong, #0b3c70);
  }

  .topbar-right {
    align-items: center;
    display: flex;
    flex: 0 1 auto;
    gap: 0.75rem;
    margin-left: auto;
    min-width: 0;
  }

  .topbar-right[hidden] {
    display: none !important;
  }

  .sidebar {
    background: var(--fdl-color-surface, #fff);
    border-right: 1px solid var(--fdl-color-border, #d7e2ec);
    grid-column: 1;
    grid-row: 2;
    height: calc(100vh - var(--shell-topbar-height));
    overflow-y: auto;
    padding: 0.75rem 0.6rem;
    position: sticky;
    top: var(--shell-topbar-height);
  }

  .nav-label {
    color: var(--fdl-color-muted, #587086);
    font-size: 0.68rem;
    font-weight: 700;
    letter-spacing: 0.07em;
    margin: 0 0 0.35rem;
    padding: 0 0.6rem;
    text-transform: uppercase;
  }

  nav {
    display: grid;
    gap: 0.15rem;
  }

  .nav-link {
    border-radius: 0.35rem;
    color: var(--fdl-color-text, #17324d);
    display: block;
    font-size: 0.84rem;
    line-height: 1.35;
    padding: 0.45rem 0.55rem;
    text-decoration: none;
  }

  .nav-link[data-level="1"] {
    margin-left: 0.75rem;
  }

  .nav-link:hover {
    background: var(--fdl-color-canvas, #f3f7fb);
  }

  .nav-link[aria-current="page"] {
    background: #e8f1f8;
    color: var(--fdl-color-brand-strong, #0b3c70);
    font-weight: 700;
  }

  a:focus-visible,
  button:focus-visible {
    outline: 3px solid var(--fdl-color-accent, #38a3a5);
    outline-offset: 2px;
  }

  .content {
    grid-column: 2;
    grid-row: 2;
    min-width: 0;
    min-height: 0;
    padding: 0.75rem 1rem;
    display: flex;
    flex-direction: column;
  }

  .content ::slotted(*) {
    flex: 1 1 auto;
    min-height: 0;
  }

  .backdrop {
    display: none;
  }

  @media (min-width: 761px) {
    .layout.is-sidebar-collapsed {
      grid-template-columns: 0 minmax(0, 1fr);
    }

    .layout.is-sidebar-collapsed .sidebar {
      border-right: 0;
      overflow: hidden;
      padding-left: 0;
      padding-right: 0;
      visibility: hidden;
    }
  }

  @media (max-width: 760px) {
    .layout {
      display: block;
    }

    .topbar {
      align-items: flex-start;
      flex-wrap: wrap;
      gap: 0.5rem 0.75rem;
    }

    .topbar-brand {
      flex: 1 1 10rem;
      white-space: normal;
    }

    .topbar-right {
      flex-basis: 100%;
      margin-left: 0;
    }

    .sidebar {
      height: calc(100dvh - var(--shell-topbar-height));
      left: 0;
      max-width: 84vw;
      position: fixed;
      top: var(--shell-topbar-height);
      transform: translateX(-102%);
      transition: transform 140ms ease, visibility 140ms ease;
      visibility: hidden;
      width: var(--shell-sidebar-width);
      z-index: 11;
    }

    .sidebar.is-open {
      transform: translateX(0);
      visibility: visible;
    }

    .backdrop {
      background: #10243b66;
      border: 0;
      display: block;
      inset: var(--shell-topbar-height) 0 0;
      padding: 0;
      position: fixed;
      visibility: hidden;
      z-index: 10;
    }

    .backdrop.is-open {
      visibility: visible;
    }

    .content {
      padding: 0.75rem;
      min-height: 0;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    *,
    *::before,
    *::after {
      scroll-behavior: auto !important;
      transition-duration: 0.01ms !important;
    }
  }
`;

function normalizePath(path) {
  if (!path || path === "/") {
    return "/";
  }

  return `/${path.replace(/^\/+|\/+$/g, "")}/`;
}

const SIDEBAR_COLLAPSED_KEY = "fdl.sidebar.collapsed";

function readSidebarCollapsed() {
  try {
    return window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "true";
  } catch {
    return false;
  }
}

function writeSidebarCollapsed(collapsed) {
  try {
    window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(Boolean(collapsed)));
  } catch {
    // Ignore unavailable storage (private mode, blocked storage, etc.).
  }
}

class FdlSiteShell extends HTMLElement {
  static get observedAttributes() {
    return ["page-title"];
  }

  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this.handleKeyDown = this.handleKeyDown.bind(this);
    this.handleViewportChange = this.handleViewportChange.bind(this);
  }

  connectedCallback() {
    if (this.shadowRoot.childElementCount > 0) {
      return;
    }

    const style = document.createElement("style");
    style.textContent = shellStyles;

    const layout = document.createElement("div");
    layout.className = "layout";

    const topbar = document.createElement("header");
    topbar.className = "topbar";

    const menuButton = document.createElement("button");
    menuButton.className = "menu-button";
    menuButton.type = "button";
    menuButton.setAttribute("aria-expanded", "false");
    menuButton.setAttribute("aria-controls", "site-navigation");
    menuButton.setAttribute("aria-label", "Toggle navigation");
    menuButton.title = "Toggle navigation";

    const menuIcon = document.createElement("span");
    menuIcon.className = "menu-icon";
    menuIcon.setAttribute("aria-hidden", "true");
    for (let index = 0; index < 3; index += 1) {
      menuIcon.append(document.createElement("span"));
    }

    menuButton.append(menuIcon);

    const topbarBrand = document.createElement("a");
    topbarBrand.className = "topbar-brand";
    topbarBrand.href = "/";
    topbarBrand.textContent = this.getTopbarTitle();

    const topbarRight = document.createElement("div");
    topbarRight.className = "topbar-right";
    topbarRight.hidden = true;
    const topbarRightSlot = document.createElement("slot");
    topbarRightSlot.name = "topbar-right";
    topbarRightSlot.addEventListener("slotchange", () => {
      const hasContent = topbarRightSlot.assignedNodes({ flatten: true }).some((node) => {
        if (node.nodeType === Node.ELEMENT_NODE) return true;
        return node.nodeType === Node.TEXT_NODE && node.textContent.trim().length > 0;
      });
      topbarRight.hidden = !hasContent;
    });
    topbarRight.append(topbarRightSlot);

    topbar.append(menuButton, topbarBrand, topbarRight);

    const sidebar = document.createElement("aside");
    sidebar.className = "sidebar";
    sidebar.id = "site-navigation";

    const navLabel = document.createElement("p");
    navLabel.className = "nav-label";
    navLabel.textContent = "Workspace";

    const nav = document.createElement("nav");
    nav.setAttribute("aria-label", "Site navigation");
    const currentPath = normalizePath(this.getAttribute("active-path") || window.location.pathname);

    for (const item of siteConfig.navigation) {
      const link = document.createElement("a");
      link.className = "nav-link";
      link.href = item.path;
      link.textContent = item.label;
      link.dataset.level = String(item.level || 0);

      if (normalizePath(item.path) === currentPath) {
        link.setAttribute("aria-current", "page");
      }

      link.addEventListener("click", () => this.closeMenu());
      nav.append(link);
    }

    sidebar.append(navLabel, nav);

    const backdrop = document.createElement("button");
    backdrop.className = "backdrop";
    backdrop.type = "button";
    backdrop.tabIndex = -1;
    backdrop.setAttribute("aria-label", "Close site navigation");
    backdrop.addEventListener("click", () => this.closeMenu());

    const content = document.createElement("main");
    content.className = "content";
    const slot = document.createElement("slot");
    content.append(slot);

    layout.append(topbar, sidebar, backdrop, content);
    this.shadowRoot.append(style, layout);

    this.mobileMedia = window.matchMedia("(max-width: 760px)");
    this.mobileMedia.addEventListener?.("change", this.handleViewportChange);

    menuButton.addEventListener("click", () => {
      if (this.isMobileView()) {
        if (this.sidebar.classList.contains("is-open")) {
          this.closeMenu();
        } else {
          this.openMenu();
        }
      } else {
        this.setSidebarCollapsed(!this.sidebarCollapsed);
        this.menuButton.focus();
      }
    });

    this.shadowRoot.addEventListener("keydown", this.handleKeyDown);
    this.layout = layout;
    this.menuButton = menuButton;
    this.sidebar = sidebar;
    this.backdrop = backdrop;
    this.topbarBrand = topbarBrand;
    this.setSidebarCollapsed(readSidebarCollapsed(), { persist: false });
    this.handleViewportChange();
  }

  attributeChangedCallback(name) {
    if (name === "page-title" && this.topbarBrand) {
      this.topbarBrand.textContent = this.getTopbarTitle();
    }
  }

  getTopbarTitle() {
    const pageTitle = (this.getAttribute("page-title") || "").trim();
    return pageTitle || siteConfig.name;
  }

  isMobileView() {
    if (this.mobileMedia) {
      return this.mobileMedia.matches;
    }
    return window.matchMedia("(max-width: 760px)").matches;
  }

  updateMenuExpanded() {
    const expanded = this.isMobileView()
      ? Boolean(this.sidebar?.classList.contains("is-open"))
      : !this.sidebarCollapsed;
    this.menuButton?.setAttribute("aria-expanded", String(Boolean(expanded)));
    const label = this.isMobileView()
      ? (expanded ? "Close navigation menu" : "Open navigation menu")
      : (expanded ? "Collapse sidebar" : "Expand sidebar");
    this.menuButton?.setAttribute("aria-label", label);
    this.menuButton?.setAttribute("title", label);
  }

  handleViewportChange() {
    if (!this.sidebar) {
      return;
    }
    this.sidebar.classList.remove("is-open");
    this.backdrop?.classList.remove("is-open");
    this.updateMenuExpanded();
  }

  setSidebarCollapsed(collapsed, options = {}) {
    const next = Boolean(collapsed);
    const { persist = true } = options;
    this.sidebarCollapsed = next;
    this.layout?.classList.toggle("is-sidebar-collapsed", next);
    if (persist) {
      writeSidebarCollapsed(next);
    }
    this.updateMenuExpanded();
  }

  handleKeyDown(event) {
    if (event.key === "Escape" && this.sidebar?.classList.contains("is-open")) {
      this.closeMenu();
      this.menuButton?.focus();
    }
  }

  openMenu() {
    if (!this.isMobileView()) {
      this.setSidebarCollapsed(false);
      return;
    }
    this.sidebar.classList.add("is-open");
    this.backdrop.classList.add("is-open");
    this.updateMenuExpanded();
  }

  closeMenu() {
    if (!this.sidebar || !this.menuButton) {
      return;
    }

    this.sidebar.classList.remove("is-open");
    this.backdrop?.classList.remove("is-open");
    this.updateMenuExpanded();
  }
}

if (!customElements.get("fdl-site-shell")) {
  customElements.define("fdl-site-shell", FdlSiteShell);
}
