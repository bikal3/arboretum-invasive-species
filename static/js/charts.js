/* Stat counter animation */
function animateCounter(el) {
  const target = parseFloat(el.dataset.target);
  const suffix = el.dataset.suffix || '';
  const isDecimal = target % 1 !== 0;
  const duration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1800;
  const start = performance.now();

  function tick(now) {
    const elapsed = now - start;
    const progress = duration ? Math.min(elapsed / duration, 1) : 1;
    const eased = 1 - Math.pow(1 - progress, 3);
    const current = target * eased;
    el.textContent = (isDecimal
      ? current.toFixed(1)
      : Math.floor(current).toLocaleString()) + suffix;
    if (progress < 1) requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

window.addEventListener('load', () => {
  document.querySelectorAll('.stat-number').forEach(animateCounter);
});

/* Hero survey grid: clustered noise thresholded to the real invasive share,
   species picked by composition, shade by each species' density mix. */
(function () {
  const canvas = document.getElementById('heroGrid');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const species = (window.speciesData || []).filter(s => s.cells_present > 0);
  const share = (window.statsData?.invasive_pct ?? 42.6) / 100;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const CELL = 14;
  const noise = (x, y, k) =>
    Math.sin(x * 0.11 + k) * Math.cos(y * 0.13 - k) +
    Math.sin((x + y) * 0.05 + k * 2) * 0.8 +
    Math.sin(x * 0.31 - y * 0.27 + k) * 0.35;

  function pick(s, r) {
    const total = s.low + s.moderate + s.high;
    if (r < s.high / total) return 1;
    if (r < (s.high + s.moderate) / total) return 0.6;
    return 0.3;
  }

  let frame;
  function draw() {
    cancelAnimationFrame(frame);
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const cols = Math.ceil(w / CELL), rows = Math.ceil(h / CELL);

    const cells = [];
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++) cells.push({ x, y, n: noise(x, y, 1.7) });
    const cut = [...cells].sort((a, b) => b.n - a.n)[Math.floor(cells.length * share)]?.n ?? 0;

    const cum = [];
    species.reduce((acc, s) => (cum.push([acc + s.composition_pct, s]), acc + s.composition_pct), 0);
    const sum = cum.length ? cum[cum.length - 1][0] : 1;
    cells.forEach(c => {
      c.delay = (c.x + c.y * 0.6) * 9 + Math.random() * 260;
      if (c.n < cut || !species.length) return;
      const t = ((noise(c.x * 0.6, c.y * 0.6, 4.2) + 2.15) / 4.3) * sum;
      const s = (cum.find(([v]) => t <= v) || cum[cum.length - 1])[1];
      c.color = s.color;
      c.alpha = pick(s, Math.random()) * Math.min(1, (c.n - cut) * 1.4 + 0.35);
    });

    const start = performance.now();
    const lastDelay = Math.max(...cells.map(c => c.delay));
    function paint(now) {
      const t = still ? Infinity : now - start;
      ctx.clearRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(167,176,138,0.09)';
      ctx.lineWidth = 1;
      for (const c of cells) {
        const px = c.x * CELL, py = c.y * CELL;
        ctx.strokeRect(px + 0.5, py + 0.5, CELL, CELL);
        if (!c.color) continue;
        const p = Math.min(Math.max((t - c.delay) / 420, 0), 1);
        if (!p) continue;
        ctx.globalAlpha = c.alpha * p;
        ctx.fillStyle = c.color;
        ctx.fillRect(px + 1, py + 1, CELL - 1, CELL - 1);
        ctx.globalAlpha = 1;
      }
      if (t < lastDelay + 420) frame = requestAnimationFrame(paint);
    }
    frame = requestAnimationFrame(paint);
  }

  draw();
  let resizeTimer, lastWidth = canvas.clientWidth;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (canvas.clientWidth === lastWidth) return; // ignore mobile URL-bar height changes
      lastWidth = canvas.clientWidth;
      draw();
    }, 200);
  });
})();

/* Sticky nav via IntersectionObserver */
const nav = document.getElementById('sticky-nav');
const hero = document.getElementById('hero');
if (nav && hero) {
  new IntersectionObserver(
    ([entry]) => nav.classList.toggle('visible', !entry.isIntersecting),
    { threshold: 0 }
  ).observe(hero);
}

/* Scroll fade-in for .fade-in-up elements */
const fadeObs = new IntersectionObserver((entries) => {
  entries.forEach(entry => {
    if (entry.isIntersecting) {
      entry.target.classList.add('visible');
      fadeObs.unobserve(entry.target);
    }
  });
}, { threshold: 0.1 });
document.querySelectorAll('.fade-in-up').forEach(el => fadeObs.observe(el));

/* Chart.js charts — skip gracefully if CDN failed to load */
if (typeof Chart === 'undefined') {
  console.warn('charts.js: Chart.js not loaded — charts skipped.');
} else {

  const INK = '#1c2a1f', RULE = 'rgba(28,42,31,0.08)', CARD = '#f8f5ec';
  Chart.defaults.font.family = "'IBM Plex Mono', ui-monospace, monospace";
  Chart.defaults.font.size = 11;
  Chart.defaults.color = '#4d5848';
  Chart.defaults.borderColor = RULE;
  Chart.defaults.plugins.tooltip.backgroundColor = INK;
  Chart.defaults.plugins.tooltip.cornerRadius = 0;
  Chart.defaults.plugins.tooltip.padding = 10;
  Chart.defaults.elements.bar.borderRadius = 0;
  Chart.defaults.plugins.legend.labels.boxWidth = 10;
  Chart.defaults.plugins.legend.labels.boxHeight = 10;
  Chart.defaults.plugins.legend.labels.padding = 16;

  /* Overview doughnut charts */
  (function () {
    const species = window.speciesData || [];
    const stats = window.statsData || {};

    new Chart(document.getElementById('speciesCompositionChart'), {
      type: 'doughnut',
      data: {
        labels: species.map(s => s.name),
        datasets: [{
          data: species.map(s => s.composition_pct),
          backgroundColor: species.map(s => s.color),
          borderWidth: 3,
          borderColor: CARD,
          hoverOffset: 6,
        }],
      },
      options: {
        cutout: '68%',
        plugins: {
          tooltip: {
            callbacks: { label: ctx => ` ${ctx.label}: ${ctx.parsed.toFixed(1)}%` },
          },
        },
      },
    });

    new Chart(document.getElementById('overallCoverageChart'), {
      type: 'doughnut',
      data: {
        labels: ['With Invasives', 'No Invasives'],
        datasets: [{
          data: [stats.invasive_pct ?? 0, stats.non_invasive_pct ?? 0],
          backgroundColor: ['#8c2a1c', '#a7b08a'],
          borderWidth: 3,
          borderColor: CARD,
          hoverOffset: 6,
        }],
      },
      options: {
        cutout: '68%',
        plugins: {
          tooltip: {
            callbacks: { label: ctx => ` ${ctx.label}: ${ctx.parsed.toFixed(1)}%` },
          },
        },
      },
    });
  })();

  /* Per-species density bar charts */
  (function () {
    (window.cardSpeciesData || []).forEach(s => {
      const canvas = document.getElementById(`densityBar_${s.code}`);
      if (!canvas) {
        console.warn(`charts.js: canvas #densityBar_${s.code} not found`);
        return;
      }
      new Chart(canvas, {
        type: 'bar',
        data: {
          labels: ['Low', 'Moderate', 'High'],
          datasets: [{
            data: [s.low, s.moderate, s.high],
            backgroundColor: [s.color + '55', s.color + 'aa', s.color],
            borderWidth: 0,
          }],
        },
        options: {
          indexAxis: 'y',
          plugins: { legend: { display: false } },
          scales: {
            x: { ticks: { font: { size: 11 } } },
            y: { ticks: { font: { size: 11 } } },
          },
        },
      });
    });
  })();

  /* Threat Index horizontal bar */
  (function () {
    const sorted = [...(window.speciesData || [])].sort((a, b) => b.threat_score - a.threat_score);
    new Chart(document.getElementById('threatIndexChart'), {
      type: 'bar',
      data: {
        labels: sorted.map(s => s.name),
        datasets: [{
          label: 'Threat Index Score',
          data: sorted.map(s => s.threat_score),
          backgroundColor: sorted.map(s => s.color),
          borderWidth: 0,
        }],
      },
      options: {
        indexAxis: 'y',
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { label: ctx => ` Score: ${ctx.parsed.x.toFixed(1)}` } },
        },
        scales: {
          x: { ticks: { font: { size: 11 } } },
          y: { ticks: { font: { size: 12 } } },
        },
      },
    });
  })();

  /* Management Effort horizontal bar */
  (function () {
    const sorted = [...(window.speciesData || [])].sort((a, b) => b.effort_pct - a.effort_pct);
    new Chart(document.getElementById('effortChart'), {
      type: 'bar',
      data: {
        labels: sorted.map(s => `${s.name} (${s.effort_tier})`),
        datasets: [{
          label: 'Relative Effort (%)',
          data: sorted.map(s => s.effort_pct),
          backgroundColor: sorted.map(s => s.color),
          borderWidth: 0,
        }],
      },
      options: {
        indexAxis: 'y',
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { label: ctx => ` Effort: ${ctx.parsed.x.toFixed(1)}%` } },
        },
        scales: {
          x: { max: 100, ticks: { font: { size: 11 } } },
          y: { ticks: { font: { size: 11 } } },
        },
      },
    });
  })();

} // end Chart.js guard
