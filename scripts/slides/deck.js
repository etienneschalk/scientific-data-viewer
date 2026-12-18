// Navigation of a slide deck (scripts/slides/build.py): one <div class="part"
// data-title> per section holding its <section> slides. The side bar is built
// here from the body's data-nav-title and data-nav-subtitle.
document.body.insertAdjacentHTML(
    'afterbegin',
    `
<nav id="nav">
  <div class="nav-head"><div></div><button id="nav-hide" title="Hide the navigation (N)">«</button></div>
  <ol id="nav-list"></ol>
  <div class="nav-keys">← → slide · ↑ ↓ section<br>N navigation</div>
</nav>
<button class="nav-show" id="nav-show" title="Show the navigation (N)">☰</button>`,
);
{
    const head = document.querySelector('.nav-head > div');
    const small = document.createElement('small');
    head.textContent = document.body.dataset.navTitle;
    small.textContent = document.body.dataset.navSubtitle;
    head.append(small);
}

const deck = document.getElementById('deck');
const foot = document.getElementById('foot');
const list = document.getElementById('nav-list');
const slides = []; // { el, part, link }
const parts = [...document.querySelectorAll('.part')].map((partEl) => {
    const title = partEl.dataset.title;
    const item = document.createElement('li');
    item.className = 'nav-part';
    const head = document.createElement('a');
    head.href = '#';
    const own = [...partEl.querySelectorAll('section')];
    head.innerHTML = `<span></span>${partEl.hasAttribute('data-new') ? '<span class="badge">new</span>' : ''}<span class="count">${own.length}</span>`;
    head.firstChild.textContent = title;
    const sub = document.createElement('ol');
    item.append(head, sub);
    list.append(item);
    const part = { title, item, first: slides.length, count: own.length };
    head.addEventListener('click', (e) => {
        e.preventDefault();
        show(part.first);
    });
    own.forEach((el) => {
        el.dataset.part = title;
        const index = slides.length;
        const li = document.createElement('li');
        const link = document.createElement('a');
        link.href = `#${index + 1}`;
        link.innerHTML = `<span></span>${el.classList.contains('new') ? '<span class="badge">new</span>' : ''}`;
        link.firstChild.textContent =
            el.dataset.nav || el.querySelector('h1, h2').textContent;
        link.addEventListener('click', (e) => {
            e.preventDefault();
            show(index);
        });
        li.append(link);
        sub.append(li);
        slides.push({ el, part, link });
    });
    return part;
});

let i = Math.min(
    Math.max(parseInt(location.hash.slice(1), 10) - 1 || 0, 0),
    slides.length - 1,
);
function show(n) {
    i = Math.min(Math.max(n, 0), slides.length - 1);
    const current = slides[i];
    slides.forEach((s, k) => {
        s.el.classList.toggle('active', k === i);
        s.link.classList.toggle('current', k === i);
    });
    parts.forEach((p) =>
        p.item.classList.toggle('current', p === current.part),
    );
    current.link.scrollIntoView({ block: 'nearest' });
    foot.textContent = `${current.part.title} · ${i - current.part.first + 1} / ${current.part.count}   —   ${i + 1} / ${slides.length}`;
    history.replaceState(null, '', `#${i + 1}`);
}
function showPart(step) {
    const p = parts.indexOf(slides[i].part) + step;
    if (p >= 0 && p < parts.length) {
        show(parts[p].first);
    }
}
const toggleNav = () => document.body.classList.toggle('nonav');
document.getElementById('nav-hide').addEventListener('click', toggleNav);
document.getElementById('nav-show').addEventListener('click', toggleNav);

document.addEventListener('keydown', (e) => {
    // Leave Ctrl+F, Ctrl+N... to the browser; full screen is its own F11
    if (e.ctrlKey || e.metaKey || e.altKey) {
        return;
    }
    if (['ArrowRight', 'PageDown', ' '].includes(e.key)) {
        show(i + 1);
    } else if (['ArrowLeft', 'PageUp'].includes(e.key)) {
        show(i - 1);
    } else if (e.key === 'ArrowDown') {
        showPart(1);
    } else if (e.key === 'ArrowUp') {
        showPart(-1);
    } else if (e.key === 'Home') {
        show(0);
    } else if (e.key === 'End') {
        show(slides.length - 1);
    } else if (e.key === 'n') {
        toggleNav();
    } else if (e.key === 'f') {
        document.fullscreenElement
            ? document.exitFullscreen()
            : document.documentElement.requestFullscreen();
    } else {
        return;
    }
    e.preventDefault();
});
deck.addEventListener('click', (e) => {
    const goto = e.target.closest('[data-goto]');
    if (goto) {
        show(slides.findIndex((s) => s.el.id === goto.dataset.goto));
        return;
    }
    const r = deck.getBoundingClientRect();
    show(e.clientX > r.left + r.width / 2 ? i + 1 : i - 1);
});
show(i);
