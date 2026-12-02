(() => {
  const filter = document.querySelector(".event-filter");
  if (!filter) return;
  const query = filter.querySelector("input");
  const result = filter.querySelector("[aria-live]");
  const events = [...document.querySelectorAll("[data-event]")];
  function refresh() {
    const words = query.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
    let count = 0;
    for (const event of events) {
      const text = event.textContent.toLowerCase();
      event.hidden = !words.every(word => text.includes(word));
      if (!event.hidden) count++;
    }
    result.textContent = count === 1 ? "1 matching event" : count + " matching events";
  }
  query.addEventListener("input", refresh);
  refresh();
  filter.hidden = false;
})();
