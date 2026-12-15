/* global document */
// Synthetic P01: infra/orders/main.json, Orders/appsettings.json and snapshot.prod.json.
const pool = 20;
const payments = 2 * 3 * 10;
const limit = 200;
const replicas = document.querySelector('#replicas');
const fix = document.querySelector('#fix');
const verdict = document.querySelector('#verdict');
const cells = document.querySelector('#cells');
const svg = (tag) => document.createElementNS('http://www.w3.org/2000/svg', tag);

// One column per pool, drawn back to front. The gutter after column ten is the S3 limit.
const columns = [];
for (let i = Number(replicas.max) + payments / pool - 1; i >= 0; i--) {
  const column = svg('g');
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
  columns[i] = column;
}

const handleScale = () => {
  const count = replicas.valueAsNumber;
  const orders = count * pool;
  const peak = orders + payments;
  const excess = peak - limit;
  document.querySelector('#previous').hidden = count === 4;
  document.querySelector('#count').textContent = count;
  document.querySelector('#orders').textContent = orders;
  document.querySelector('#peak').textContent = peak;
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
  columns.forEach((column, i) => {
    const first = i * pool;
    column.toggleAttribute('data-over', first >= limit && first < peak);
    let fill = '#2c2b32';
    if (first < payments) fill = '#5fb98a';
    else if (first < peak) fill = first < limit ? '#f2f1ed' : '#e0715a';
    column.setAttribute('fill', fill);
  });
};
replicas.addEventListener('input', handleScale);
fix.addEventListener('click', () => {
  replicas.value = verdict.dataset.state === 'under' ? '12' : '6';
  handleScale();
});
handleScale();
replicas.hidden = false;
fix.hidden = false;
document.querySelector('#plot').setAttribute('data-ready', '');

const cases = document.querySelector('#cases');
const controls = cases.querySelectorAll('button');
const handleCase = (selected) => {
  controls.forEach(button => {
    button.setAttribute('aria-pressed', String(button === selected));
    document.getElementById(button.getAttribute('aria-controls')).hidden = button !== selected;
  });
};
controls.forEach(button => button.addEventListener('click', () => handleCase(button)));
handleCase(controls[0]);
cases.hidden = false;
