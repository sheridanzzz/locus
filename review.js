/* global document, matchMedia, setTimeout, clearTimeout, IntersectionObserver */
// Synthetic P01: infra/orders/main.json, Orders/appsettings.json and snapshot.prod.json.
const pool = 20;
const payments = 2 * 3 * 10;
const limit = 200;
const replicas = document.querySelector('#replicas');
const fix = document.querySelector('#fix');
const verdict = document.querySelector('#verdict');
const cells = document.querySelector('#cells');
const hitAreas = document.querySelector('#hit-areas');
const play = document.querySelector('#play');
const workloads = document.querySelectorAll('[data-workload]');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const motion = { duration: 180, easing: 'cubic-bezier(.22,.8,.24,1)' };
const svg = (tag) => document.createElementNS('http://www.w3.org/2000/svg', tag);

const columns = [];
let selectedWorkload;
const inspect = (workload) => {
  selectedWorkload = workload;
  const count = replicas.valueAsNumber;
  const details = document.querySelector('#inspection');
  const operand = document.querySelector('#operand');
  if (workload === 'payments') {
    details.textContent = 'Two active revisions, each with 3 replicas and a pool of 10.';
    operand.textContent = '2 × 3 × 10 = 60';
  } else if (workload === 'orders') {
    details.textContent = `Each of the ${count} orders-api replicas has a pool of 20.`;
    operand.textContent = `${count} × 20 = ${count * pool}`;
  } else {
    details.textContent = 'Select a workload to isolate its share.';
    operand.textContent = '';
  }
  workloads.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.workload === workload)));
  columns.forEach(({ column, service }) => {
    column.toggleAttribute('data-muted', !!workload && workload !== service);
  });
};
const handleInspect = workload => inspect(workload === selectedWorkload ? null : workload);
workloads.forEach(button => {
  button.disabled = false;
  button.addEventListener('click', () => handleInspect(button.dataset.workload));
});

// One column per pool, drawn back to front. The gutter after column ten is the S3 limit.
for (let i = Number(replicas.max) + payments / pool - 1; i >= 0; i--) {
  const column = svg('g');
  column.dataset.column = i;
  const gap = i >= limit / pool ? 12 : 0;
  column.setAttribute('transform', `translate(${12 + i * 18 + gap} ${211 - i * 9 - gap / 2})`);
  for (let j = 0; j < pool; j++) {
    const worker = svg('use');
    worker.setAttribute('href', '#worker');
    worker.setAttribute('x', j * 14);
    worker.setAttribute('y', j * 7);
    column.append(worker);
  }
  cells.append(column);
  const service = i * pool < payments ? 'payments' : 'orders';
  // The hit plane stays put as the stack lifts, preventing pointer flicker.
  const hit = svg('path');
  hit.dataset.column = i;
  hit.setAttribute('d', 'M0 0l18-9 280 140-18 9Z');
  const over = i * pool >= limit;
  hit.setAttribute('transform', column.getAttribute('transform') + (over ? ' translate(0 -10)' : ''));
  hit.addEventListener('pointerenter', event => {
    if (!reduced.matches && event.pointerType !== 'touch') column.style.setProperty('--rise', over ? '-20px' : '-10px');
  });
  hit.addEventListener('pointerleave', () => column.style.removeProperty('--rise'));
  hit.addEventListener('click', () => handleInspect(service));
  hitAreas.append(hit);
  columns[i] = { column, hit, service };
}

let timer;
let paused = false;
const updatePlayer = () => {
  play.toggleAttribute('data-playing', !!timer);
  const label = play.querySelector('span');
  if (reduced.matches) label.textContent = replicas.value === '4' ? 'After PR' : 'Before PR';
  else if (timer) label.textContent = 'Pause';
  else label.textContent = paused ? 'Resume' : 'Play PR';
};
const stopReplay = () => {
  clearTimeout(timer);
  timer = undefined;
  paused = false;
};

const handleScale = () => {
  const count = replicas.valueAsNumber;
  const orders = count * pool;
  const peak = orders + payments;
  const excess = peak - limit;
  document.querySelector('#previous').hidden = count === 4;
  document.querySelector('#count').textContent = count;
  document.querySelector('#orders').textContent = orders;
  const total = document.querySelector('#peak');
  const delta = peak - Number(total.textContent);
  total.textContent = peak;
  if (delta && !reduced.matches) {
    total.animate([{ translate: `0 ${Math.sign(delta) * 6}px` }, {}], motion);
  }
  document.querySelector('#formula').textContent = `${count} × ${pool} + 2 × 3 × 10 = ${peak}`;
  const finding = document.querySelector('#finding');
  if (excess > 0) {
    verdict.dataset.state = 'over';
    verdict.textContent = `${excess} over limit`;
    finding.textContent = 'At peak, orders-api and payments-worker could exhaust ordersdb.';
  } else if (excess === 0) {
    verdict.dataset.state = 'at';
    verdict.textContent = 'At limit';
    finding.textContent = 'Peak demand reaches the S3 limit with no headroom.';
  } else {
    verdict.dataset.state = 'under';
    verdict.textContent = `${-excess} spare`;
    finding.textContent = 'Both services fit within the S3 worker limit at this replica count.';
  }
  fix.textContent = excess >= 0 ? 'Try 6 replicas' : 'Reset to 12';
  columns.forEach(({ column, hit }, i) => {
    const first = i * pool;
    hit.setAttribute('pointer-events', first < peak ? 'auto' : 'none');
    if (first >= peak) column.style.removeProperty('--rise');
    column.toggleAttribute('data-idle', first >= peak);
    column.toggleAttribute('data-over', first >= limit && first < peak);
    let fill = '#2c2b32';
    if (first < payments) fill = '#5fb98a';
    else if (first < peak) fill = first < limit ? '#f2f1ed' : '#e0715a';
    column.setAttribute('fill', fill);
  });
  if (selectedWorkload === 'orders') inspect(selectedWorkload);
  updatePlayer();
};

// Hold at the baseline and the exact ceiling so both states can be read.
const replayStep = count => {
  replicas.value = count;
  const hold = count === 4 || count * pool + payments === limit;
  timer = count < 12 ? setTimeout(() => replayStep(count + 1), hold ? 850 : 280) : undefined;
  handleScale();
};
play.addEventListener('click', () => {
  if (timer) {
    stopReplay();
    paused = true;
    updatePlayer();
    return;
  }
  inspect(null);
  if (reduced.matches) {
    replicas.value = replicas.value === '4' ? '12' : '4';
    handleScale();
    return;
  }
  const start = paused ? replicas.valueAsNumber + 1 : 4;
  paused = false;
  replayStep(start);
});
reduced.addEventListener('change', () => {
  stopReplay();
  if (reduced.matches) document.getAnimations().forEach(animation => animation.cancel());
  updatePlayer();
});
replicas.addEventListener('input', () => {
  stopReplay();
  handleScale();
});
fix.addEventListener('click', () => {
  stopReplay();
  inspect(null);
  replicas.value = verdict.dataset.state === 'under' ? '12' : '6';
  handleScale();
});
handleScale();
replicas.hidden = false;
fix.hidden = false;
play.hidden = false;
document.querySelector('#plot').setAttribute('data-ready', '');

// The 3D hero loads only once the chart is on screen, with WebGL 2 and motion allowed.
const stage = document.querySelector('#stage');
const canRender3d = () => {
  try {
    return !reduced.matches && !!document.createElement('canvas').getContext('webgl2');
  } catch {
    return false;
  }
};
new IntersectionObserver((entries, observer) => {
  if (!entries.some(entry => entry.isIntersecting)) return;
  observer.disconnect();
  if (canRender3d()) import('./hero3d.js').then(module => module.mount(stage)).catch(() => {});
}).observe(stage);
if (!reduced.matches) {
  columns.forEach(({ column }, i) => {
    column.animate([{ translate: '0 26px', opacity: .15 }, {}], {
      ...motion, delay: i * 28, fill: 'backwards',
    });
  });
}

const reveal = element => {
  if (reduced.matches) return;
  element.animate([{ transform: 'translateY(8px)', opacity: .35 }, {}], motion);
};
document.querySelectorAll('details').forEach(details => {
  details.addEventListener('toggle', () => {
    if (details.open) reveal(details.lastElementChild);
  });
});

// Each part of a review card arrives in order, like a comment being posted.
const revealPost = article => {
  if (reduced.matches) return;
  [...article.children].forEach((child, i) => {
    child.animate([{ transform: 'translateY(8px)', opacity: .35 }, {}], { ...motion, delay: i * 45, fill: 'backwards' });
  });
};

const cases = document.querySelector('#cases');
const controls = cases.querySelectorAll('button');
const handleCase = (selected) => {
  controls.forEach(button => {
    button.setAttribute('aria-pressed', String(button === selected));
    const article = document.getElementById(button.getAttribute('aria-controls'));
    const entering = article.hidden && button === selected;
    article.hidden = button !== selected;
    if (entering) revealPost(article);
  });
};
controls.forEach(button => button.addEventListener('click', () => handleCase(button)));
handleCase(controls[0]);
cases.hidden = false;
new IntersectionObserver((entries, observer) => {
  if (!entries.some(entry => entry.isIntersecting)) return;
  observer.disconnect();
  revealPost(document.querySelector('#finds article:not([hidden])'));
}, { threshold: .35 }).observe(document.querySelector('#finds'));
