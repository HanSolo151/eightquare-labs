(() => {
  const board = document.getElementById("board");
  const details = document.getElementById("details");
  const glyphs = { p: "♟", n: "♞", b: "♝", r: "♜", q: "♛", k: "♚", P: "♙", N: "♘", B: "♗", R: "♖", Q: "♕", K: "♔" };
  function draw(fen) {
    const rows = fen.split(" ")[0].split("/");
    rows.forEach((row, rank) => {
      let file = 0;
      for (const token of row) {
        const count = /[1-8]/.test(token) ? Number(token) : 1;
        for (let i = 0; i < count && file < 8; i++, file++) {
          const square = document.createElement("span");
          square.className = `square ${(rank + file) % 2 ? "dark" : "light"}`;
          square.textContent = count === 1 ? glyphs[token] || "" : "";
          board.append(square);
        }
      }
    });
  }
  fetch("/__offline_spar__/latest", { cache: "no-store" }).then((response) => {
    if (!response.ok) throw new Error("No cached spar");
    return response.json();
  }).then((position) => {
    draw(position.fenBefore);
    details.textContent = `Move ${Math.floor(position.ply / 2) + 1} vs ${position.opponentUsername || "your saved game"}. The position is cached on this device; reconnect to play it.`;
  }).catch(() => {
    details.textContent = "No spar position has been cached on this device yet. Reconnect and open one flagged position to save it for offline viewing.";
    board.hidden = true;
  });
})();
