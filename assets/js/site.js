/* Minimal progressive enhancement: mobile menu, current-section highlight,
   back-to-top visibility, and an accessible image lightbox.
   Everything on the page remains readable and navigable without this file. */
(function () {
  "use strict";
  var doc = document.documentElement;
  doc.classList.remove("no-js");

  /* ---- Mobile menu ---- */
  var toggle = document.querySelector(".nav__toggle");
  var menu = document.getElementById("nav-menu");
  function setMenu(open) {
    toggle.setAttribute("aria-expanded", String(open));
    menu.classList.toggle("is-open", open);
  }
  if (toggle && menu) {
    toggle.addEventListener("click", function () {
      setMenu(toggle.getAttribute("aria-expanded") !== "true");
    });
    menu.addEventListener("click", function (e) {
      if (e.target.closest("a")) setMenu(false);
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && toggle.getAttribute("aria-expanded") === "true") {
        setMenu(false);
        toggle.focus();
      }
    });
    document.addEventListener("click", function (e) {
      if (!e.target.closest(".nav")) setMenu(false);
    });
  }

  /* ---- Current-section highlight ---- */
  var links = Array.prototype.slice.call(document.querySelectorAll(".nav__link"));
  var sections = Array.prototype.slice.call(document.querySelectorAll("[data-section]"));
  function mark(id) {
    links.forEach(function (a) {
      if (a.getAttribute("href") === "#" + id) a.setAttribute("aria-current", "true");
      else a.removeAttribute("aria-current");
    });
  }
  if ("IntersectionObserver" in window && sections.length) {
    var visible = {};
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { visible[en.target.id] = en.isIntersecting; });
      for (var i = sections.length - 1; i >= 0; i--) {
        if (visible[sections[i].id]) { mark(sections[i].id); return; }
      }
    }, { rootMargin: "-35% 0px -60% 0px" });
    sections.forEach(function (s) { io.observe(s); });
  }

  /* ---- Back to top ---- */
  var toTop = document.querySelector(".to-top");
  if (toTop) {
    var onScroll = function () { toTop.hidden = window.scrollY < 900; };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }

  /* ---- Lightbox ---- */
  var dialog = document.getElementById("lightbox");
  if (!dialog || typeof dialog.showModal !== "function") return; // links simply open the image
  var big = dialog.querySelector(".lightbox__img");
  var cap = dialog.querySelector(".lightbox__caption");
  var closeBtn = dialog.querySelector(".lightbox__close");
  var opener = null;

  document.addEventListener("click", function (e) {
    var link = e.target.closest("a.zoom");
    if (!link || e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return;
    e.preventDefault();
    var thumb = link.querySelector("img");
    var fig = link.closest("figure");
    var figcap = fig && fig.querySelector("figcaption");
    opener = link;
    big.removeAttribute("src");
    big.width = Number(link.dataset.width) || 0;
    big.height = Number(link.dataset.height) || 0;
    big.src = link.getAttribute("href");
    big.alt = thumb ? thumb.alt : "";
    cap.textContent = figcap ? figcap.textContent : "";
    doc.classList.add("has-lightbox");
    dialog.showModal();
    closeBtn.focus();
  });

  function close() { if (dialog.open) dialog.close(); }
  closeBtn.addEventListener("click", close);
  dialog.addEventListener("click", function (e) {
    if (e.target === dialog || e.target.classList.contains("lightbox__frame")) close();
  });
  dialog.addEventListener("close", function () {
    doc.classList.remove("has-lightbox");
    if (opener) opener.focus();
  });
})();
