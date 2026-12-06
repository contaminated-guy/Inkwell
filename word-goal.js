// Adds a panel that shows progress toward a 2,000-word chapter goal.
api.addPanel("Chapter goal", el => {
  const show = () => {
    const n = api.getText().trim().split(/\s+/).filter(Boolean).length;
    el.textContent = n + " / 2000 words";
  };
  show(); api.on("wordcount", show);
});
