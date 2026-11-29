(function () {
  const countdown = document.getElementById('countdown');
  if (!countdown) return;

  const target = new Date(countdown.getAttribute('data-target')).getTime();
  if (Number.isNaN(target)) return;

  const monthElement = document.getElementById('cd-mo');
  const dayElement = document.getElementById('cd-days');
  const hourElement = document.getElementById('cd-hours');
  const minuteElement = document.getElementById('cd-mins');
  const secondElement = document.getElementById('cd-secs');

  function updateCountdown() {
    const remaining = Math.max(0, target - Date.now());
    const totalSeconds = Math.floor(remaining / 1000);
    const months = Math.floor(totalSeconds / 2592000);
    const afterMonths = totalSeconds - months * 2592000;
    const days = Math.floor(afterMonths / 86400);
    const hours = Math.floor((afterMonths % 86400) / 3600);
    const minutes = Math.floor((afterMonths % 3600) / 60);
    const seconds = totalSeconds % 60;

    monthElement.textContent = months;
    dayElement.textContent = days;
    hourElement.textContent = hours;
    minuteElement.textContent = minutes;
    secondElement.textContent = String(seconds).padStart(2, '0');
  }

  updateCountdown();
  setInterval(updateCountdown, 1000);
})();
