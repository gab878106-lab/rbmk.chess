"use strict";

    const FILES = "abcdefgh";
    const PIECES = {
      k: { name: "Console centrale", icon: "🖥️" },
      q: { name: "Alarme", icon: "🚨" },
      r: { name: "Tableau électrique", icon: "⚡" },
      b: { name: "Manomètre", icon: "⏱️" },
      n: { name: "Téléphone d’urgence", icon: "☎️" },
      p: { name: "Bouton de commande", icon: "🔘" }
    };
    const PROMOTIONS = ["q", "r", "b", "n"];
    const boardElement = document.getElementById("board");
    const statusCard = document.getElementById("status-card");
    const turnLabel = document.getElementById("turn-label");
    const statusText = document.getElementById("status-text");
    const moveCount = document.getElementById("move-count");
    const promotionDialog = document.getElementById("promotion");
    const promotionOptions = document.getElementById("promotion-options");
    const opponentMode = document.getElementById("opponent-mode");
    const aiLevel = document.getElementById("ai-level");
    const moveListElement = document.getElementById("move-list");

    let game;
    let flipped = false;
    let selected = null;
    let selectedMoves = [];
    let lastMove = null;
    let aiTimer = null;
    let moveHistory = [];
    let undoStack = [];
    let positionCounts = new Map();

    function initialGame() {
      return {
        board: [
          [..."rnbqkbnr"].map(type => ({ type, color: "b" })),
          Array.from({ length: 8 }, () => ({ type: "p", color: "b" })),
          ...Array.from({ length: 4 }, () => Array(8).fill(null)),
          Array.from({ length: 8 }, () => ({ type: "p", color: "w" })),
          [..."rnbqkbnr"].map(type => ({ type, color: "w" }))
        ],
        turn: "w",
        castling: { K: true, Q: true, k: true, q: true },
        enPassant: null,
        fullmove: 1,
        halfmove: 0
      };
    }

    function inside(row, col) {
      return row >= 0 && row < 8 && col >= 0 && col < 8;
    }

    function cloneGame(source) {
      return {
        board: source.board.map(row => row.map(piece => piece && { ...piece })),
        turn: source.turn,
        castling: { ...source.castling },
        enPassant: source.enPassant && { ...source.enPassant },
        fullmove: source.fullmove,
        halfmove: source.halfmove || 0
      };
    }

    function findKing(position, color) {
      for (let row = 0; row < 8; row++) {
        for (let col = 0; col < 8; col++) {
          const piece = position.board[row][col];
          if (piece && piece.type === "k" && piece.color === color) return { row, col };
        }
      }
      return null;
    }

    function isAttacked(position, row, col, byColor) {
      const pawnRow = row + (byColor === "w" ? 1 : -1);
      for (const dc of [-1, 1]) {
        const c = col + dc;
        if (inside(pawnRow, c)) {
          const piece = position.board[pawnRow][c];
          if (piece && piece.color === byColor && piece.type === "p") return true;
        }
      }

      for (const [dr, dc] of [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]]) {
        const r = row + dr;
        const c = col + dc;
        if (inside(r, c)) {
          const piece = position.board[r][c];
          if (piece && piece.color === byColor && piece.type === "n") return true;
        }
      }

      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (dr === 0 && dc === 0) continue;
          const r = row + dr;
          const c = col + dc;
          if (inside(r, c)) {
            const piece = position.board[r][c];
            if (piece && piece.color === byColor && piece.type === "k") return true;
          }
        }
      }

      const rays = [
        { directions: [[-1, 0], [1, 0], [0, -1], [0, 1]], types: ["r", "q"] },
        { directions: [[-1, -1], [-1, 1], [1, -1], [1, 1]], types: ["b", "q"] }
      ];
      for (const ray of rays) {
        for (const [dr, dc] of ray.directions) {
          let r = row + dr;
          let c = col + dc;
          while (inside(r, c)) {
            const piece = position.board[r][c];
            if (piece) {
              if (piece.color === byColor && ray.types.includes(piece.type)) return true;
              break;
            }
            r += dr;
            c += dc;
          }
        }
      }
      return false;
    }

    function inCheck(position, color) {
      const king = findKing(position, color);
      return king ? isAttacked(position, king.row, king.col, color === "w" ? "b" : "w") : true;
    }

    function pseudoMoves(position, row, col) {
      const piece = position.board[row][col];
      if (!piece) return [];
      const moves = [];
      const add = (r, c, extra) => {
        if (inside(r, c)) {
          const target = position.board[r][c];
          if (!target || (target.color !== piece.color && target.type !== "k")) {
            moves.push({ from: { row, col }, to: { row: r, col: c }, ...(extra || {}) });
          }
        }
      };

      if (piece.type === "p") {
        const direction = piece.color === "w" ? -1 : 1;
        const startRow = piece.color === "w" ? 6 : 1;
        const promotionRow = piece.color === "w" ? 0 : 7;
        const nextRow = row + direction;
        if (inside(nextRow, col) && !position.board[nextRow][col]) {
          add(nextRow, col, { promotion: nextRow === promotionRow });
          const doubleRow = row + direction * 2;
          if (row === startRow && !position.board[doubleRow][col]) add(doubleRow, col);
        }
        for (const dc of [-1, 1]) {
          const targetCol = col + dc;
          if (!inside(nextRow, targetCol)) continue;
          const target = position.board[nextRow][targetCol];
          if (target && target.color !== piece.color && target.type !== "k") {
            add(nextRow, targetCol, { promotion: nextRow === promotionRow });
          } else if (position.enPassant && position.enPassant.row === nextRow && position.enPassant.col === targetCol) {
            moves.push({
              from: { row, col },
              to: { row: nextRow, col: targetCol },
              enPassant: true
            });
          }
        }
      } else if (piece.type === "n") {
        for (const [dr, dc] of [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]]) {
          add(row + dr, col + dc);
        }
      } else if (piece.type === "k") {
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            if (dr !== 0 || dc !== 0) add(row + dr, col + dc);
          }
        }
        const homeRow = piece.color === "w" ? 7 : 0;
        const enemy = piece.color === "w" ? "b" : "w";
        if (row === homeRow && col === 4 && !inCheck(position, piece.color)) {
          const kingSide = piece.color === "w" ? "K" : "k";
          const queenSide = piece.color === "w" ? "Q" : "q";
          if (position.castling[kingSide] && !position.board[homeRow][5] && !position.board[homeRow][6] &&
              position.board[homeRow][7] && position.board[homeRow][7].type === "r" &&
              position.board[homeRow][7].color === piece.color &&
              !isAttacked(position, homeRow, 5, enemy) && !isAttacked(position, homeRow, 6, enemy)) {
            moves.push({ from: { row, col }, to: { row: homeRow, col: 6 }, castle: "king" });
          }
          if (position.castling[queenSide] && !position.board[homeRow][1] && !position.board[homeRow][2] &&
              !position.board[homeRow][3] && position.board[homeRow][0] &&
              position.board[homeRow][0].type === "r" && position.board[homeRow][0].color === piece.color &&
              !isAttacked(position, homeRow, 3, enemy) && !isAttacked(position, homeRow, 2, enemy)) {
            moves.push({ from: { row, col }, to: { row: homeRow, col: 2 }, castle: "queen" });
          }
        }
      } else {
        const directions = [];
        if (piece.type === "r" || piece.type === "q") directions.push([-1, 0], [1, 0], [0, -1], [0, 1]);
        if (piece.type === "b" || piece.type === "q") directions.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
        for (const [dr, dc] of directions) {
          let r = row + dr;
          let c = col + dc;
          while (inside(r, c)) {
            const target = position.board[r][c];
            if (!target) {
              add(r, c);
            } else {
              if (target.color !== piece.color) add(r, c);
              break;
            }
            r += dr;
            c += dc;
          }
        }
      }
      return moves;
    }

    function positionKey(position) {
      const boardKey = position.board.map(row => row.map(piece => piece ? piece.color + piece.type : "--").join("")).join("/");
      const castlingKey = ["K", "Q", "k", "q"].filter(key => position.castling[key]).join("") || "-";
      const ep = position.enPassant ? squareName(position.enPassant.row, position.enPassant.col) : "-";
      return `${boardKey} ${position.turn} ${castlingKey} ${ep}`;
    }

    function insufficientMaterial(position) {
      const pieces = [];
      for (const row of position.board) for (const piece of row) if (piece && piece.type !== "k") pieces.push(piece);
      if (pieces.length === 0) return true;
      if (pieces.length === 1 && ["b", "n"].includes(pieces[0].type)) return true;
      if (pieces.length && pieces.every(piece => piece.type === "b")) {
        const bishopSquares = [];
        for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
          const p = position.board[r][c];
          if (p && p.type === "b") bishopSquares.push((r + c) % 2);
        }
        return bishopSquares.every(color => color === bishopSquares[0]);
      }
      return false;
    }

    function drawReason(position) {
      if (position.halfmove >= 100) return "Nulle — règle des 50 coups.";
      if ((positionCounts.get(positionKey(position)) || 0) >= 3) return "Nulle — répétition de position.";
      if (insufficientMaterial(position)) return "Nulle — matériel insuffisant.";
      return null;
    }

    function applyMove(position, move) {
      const next = cloneGame(position);
      const { from, to } = move;
      const piece = next.board[from.row][from.col];
      const captured = next.board[to.row][to.col];

      if (piece.type === "k") {
        if (piece.color === "w") {
          next.castling.K = false;
          next.castling.Q = false;
        } else {
          next.castling.k = false;
          next.castling.q = false;
        }
        if (move.castle) {
          const rookFrom = move.castle === "king" ? 7 : 0;
          const rookTo = move.castle === "king" ? 5 : 3;
          next.board[from.row][rookTo] = next.board[from.row][rookFrom];
          next.board[from.row][rookFrom] = null;
        }
      }

      if (piece.type === "r") {
        if (from.row === 7 && from.col === 0) next.castling.Q = false;
        if (from.row === 7 && from.col === 7) next.castling.K = false;
        if (from.row === 0 && from.col === 0) next.castling.q = false;
        if (from.row === 0 && from.col === 7) next.castling.k = false;
      }
      if (captured && captured.type === "r") {
        if (to.row === 7 && to.col === 0) next.castling.Q = false;
        if (to.row === 7 && to.col === 7) next.castling.K = false;
        if (to.row === 0 && to.col === 0) next.castling.q = false;
        if (to.row === 0 && to.col === 7) next.castling.k = false;
      }

      const isCapture = Boolean(captured || move.enPassant);
      next.halfmove = piece.type === "p" || isCapture ? 0 : (next.halfmove || 0) + 1;
      if (move.enPassant) next.board[from.row][to.col] = null;
      next.board[to.row][to.col] = { ...piece, type: move.promotionType || piece.type };
      next.board[from.row][from.col] = null;
      next.enPassant = piece.type === "p" && Math.abs(to.row - from.row) === 2
        ? { row: (to.row + from.row) / 2, col: from.col }
        : null;
      if (piece.color === "b") next.fullmove++;
      next.turn = piece.color === "w" ? "b" : "w";
      return next;
    }

    function legalMoves(position, row, col) {
      const piece = position.board[row][col];
      if (!piece || piece.color !== position.turn) return [];
      return pseudoMoves(position, row, col).filter(move => !inCheck(applyMove(position, move), piece.color));
    }

    function allLegalMoves(position, color) {
      const moves = [];
      for (let row = 0; row < 8; row++) {
        for (let col = 0; col < 8; col++) {
          const piece = position.board[row][col];
          if (piece && piece.color === color) moves.push(...legalMoves(position, row, col));
        }
      }
      return moves;
    }

    const PIECE_VALUES = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 20000 };

    function evaluate(position) {
      let score = 0;
      for (let row = 0; row < 8; row++) {
        for (let col = 0; col < 8; col++) {
          const piece = position.board[row][col];
          if (!piece) continue;
          const sign = piece.color === "b" ? 1 : -1;
          let value = PIECE_VALUES[piece.type];
          const center = 3.5 - (Math.abs(3.5 - row) + Math.abs(3.5 - col)) / 2;
          if (piece.type === "n" || piece.type === "b") value += center * 8;
          if (piece.type === "p") value += (piece.color === "b" ? row - 1 : 6 - row) * 7;
          score += sign * value;
        }
      }
      return score;
    }

    function moveOrder(position, move) {
      const target = position.board[move.to.row][move.to.col];
      const attacker = position.board[move.from.row][move.from.col];
      let score = target ? 10 * PIECE_VALUES[target.type] - PIECE_VALUES[attacker.type] : 0;
      if (move.enPassant) score += 1000;
      if (move.promotion) score += PIECE_VALUES.q;
      if (move.castle) score += 40;
      return score;
    }

    function scoreFor(color, position) {
      return color === "b" ? evaluate(position) : -evaluate(position);
    }

    function scoreAfterBestReply(position, move, moverColor) {
      const next = applyMove(position, move);
      const replies = allLegalMoves(next, next.turn);
      if (replies.length === 0) return inCheck(next, next.turn) ? 100000 : 0;

      let worstScore = Infinity;
      for (const reply of replies) {
        worstScore = Math.min(worstScore, scoreFor(moverColor, applyMove(next, reply)));
      }
      return worstScore;
    }

    function assessMove(position, playedMove, isMate) {
      if (isMate) return { label: "Brillant", className: "quality-brilliant" };

      const candidates = allLegalMoves(position, position.turn);
      let bestScore = -Infinity;
      let playedScore = -Infinity;
      for (const candidate of candidates) {
        const sameMove = candidate.from.row === playedMove.from.row &&
          candidate.from.col === playedMove.from.col &&
          candidate.to.row === playedMove.to.row &&
          candidate.to.col === playedMove.to.col;
        const scoredMove = candidate.promotion
          ? { ...candidate, promotionType: sameMove ? playedMove.promotionType || "q" : "q" }
          : candidate;
        const score = scoreAfterBestReply(position, scoredMove, position.turn);
        bestScore = Math.max(bestScore, score);
        if (sameMove) playedScore = score;
      }

      const loss = bestScore - playedScore;
      if (loss <= 5) return { label: "Meilleur", className: "quality-best" };
      if (loss <= 35) return { label: "Excellent", className: "quality-excellent" };
      if (loss <= 90) return { label: "Bon", className: "quality-good" };
      if (loss <= 180) return { label: "Imprécision", className: "quality-inaccuracy" };
      if (loss <= 350) return { label: "Erreur", className: "quality-mistake" };
      return { label: "Gaffe", className: "quality-blunder" };
    }

    function search(position, depth, alpha, beta, ply) {
      if (depth === 0) {
        if (!inCheck(position, position.turn)) return evaluate(position);
        const evasions = allLegalMoves(position, position.turn);
        if (evasions.length === 0) {
          return position.turn === "b" ? -100000 + ply : 100000 - ply;
        }
        return evaluate(position);
      }

      let moves = allLegalMoves(position, position.turn);
      if (moves.length === 0) {
        if (!inCheck(position, position.turn)) return 0;
        return position.turn === "b" ? -100000 + ply : 100000 - ply;
      }

      moves = moves.map(move => move.promotion ? { ...move, promotionType: "q" } : move);
      moves.sort((a, b) => moveOrder(position, b) - moveOrder(position, a));
      const maximizing = position.turn === "b";
      let best = maximizing ? -Infinity : Infinity;
      for (const move of moves) {
        const score = search(applyMove(position, move), depth - 1, alpha, beta, ply + 1);
        if (maximizing) {
          best = Math.max(best, score);
          alpha = Math.max(alpha, best);
        } else {
          best = Math.min(best, score);
          beta = Math.min(beta, best);
        }
        if (beta <= alpha) break;
      }
      return best;
    }

    function chooseAiMove() {
      const moves = allLegalMoves(game, "b");
      if (moves.length === 0 || drawReason(game)) return null;
      if (aiLevel.value === "beginner") {
        const move = moves[Math.floor(Math.random() * moves.length)];
        return move.promotion ? { ...move, promotionType: "q" } : move;
      }

      const depth = aiLevel.value === "expert" ? 3 : 2;
      let bestScore = -Infinity;
      let bestMoves = [];
      const orderedMoves = moves.map(move => move.promotion ? { ...move, promotionType: "q" } : move);
      orderedMoves.sort((a, b) => moveOrder(game, b) - moveOrder(game, a));
      for (const move of orderedMoves) {
        const score = search(applyMove(game, move), depth - 1, -Infinity, Infinity, 1);
        if (score > bestScore) {
          bestScore = score;
          bestMoves = [move];
        } else if (score === bestScore) {
          bestMoves.push(move);
        }
      }
      return bestMoves[Math.floor(Math.random() * bestMoves.length)];
    }

    function squareName(row, col) {
      return FILES[col] + (8 - row);
    }

    function render() {
      boardElement.replaceChildren();
      const checkedKing = inCheck(game, game.turn) ? findKing(game, game.turn) : null;
      for (let displayRow = 0; displayRow < 8; displayRow++) {
        for (let displayCol = 0; displayCol < 8; displayCol++) {
          const row = flipped ? 7 - displayRow : displayRow;
          const col = flipped ? 7 - displayCol : displayCol;
          const square = document.createElement("button");
          square.type = "button";
          square.className = "square " + ((row + col) % 2 === 0 ? "light" : "dark");
          square.setAttribute("role", "gridcell");
          square.setAttribute("aria-label", squareName(row, col));
          square.dataset.row = String(row);
          square.dataset.col = String(col);
          if (selected && selected.row === row && selected.col === col) square.classList.add("selected");
          if (lastMove && ((lastMove.from.row === row && lastMove.from.col === col) ||
              (lastMove.to.row === row && lastMove.to.col === col))) square.classList.add("last-move");
          if (checkedKing && checkedKing.row === row && checkedKing.col === col) square.classList.add("in-check");

          const movesHere = selectedMoves.some(move => move.to.row === row && move.to.col === col);
          if (movesHere) square.classList.add("legal");
          if ((flipped ? displayCol === 7 : displayCol === 0) || (flipped ? displayRow === 7 : displayRow === 0)) {
            const coordinate = document.createElement("span");
            coordinate.className = "coordinate";
            coordinate.textContent = flipped
              ? (displayRow === 7 ? FILES[col] : "") + (displayCol === 7 ? 8 - row : "")
              : (displayRow === 7 ? FILES[col] : "") + (displayCol === 0 ? 8 - row : "");
            square.append(coordinate);
          }

          const piece = game.board[row][col];
          if (piece) {
            const card = document.createElement("span");
            card.className = "piece " + (piece.color === "w" ? "console-green" : "console-red");
            card.setAttribute("aria-hidden", "true");
            const icon = document.createElement("span");
            icon.className = "piece-icon";
            icon.textContent = PIECES[piece.type].icon;
            const name = document.createElement("span");
            name.className = "piece-name";
            name.textContent = PIECES[piece.type].name;
            card.append(icon, name);
            square.append(card);
            square.setAttribute("aria-label", squareName(row, col) + ", " + PIECES[piece.type].name +
              (piece.color === "w" ? ", pupitre vert" : ", pupitre rouge"));
          }
          square.addEventListener("click", onSquareClick);
          boardElement.append(square);
        }
      }
      updateStatus();
      renderMoveHistory();
    }

    function renderMoveHistory() {
      moveListElement.replaceChildren();
      if (moveHistory.length === 0) {
        const empty = document.createElement("li");
        empty.className = "move-empty";
        empty.textContent = "Les coups joués apparaîtront ici.";
        moveListElement.append(empty);
        return;
      }

      for (const entry of moveHistory) {
        const item = document.createElement("li");
        item.className = "move-entry";
        const description = document.createElement("span");
        description.className = "move-description";
        description.textContent = entry.description;
        const badge = document.createElement("span");
        badge.className = "quality-badge " + entry.quality.className;
        badge.textContent = entry.quality.label;
        item.append(description, badge);
        moveListElement.append(item);
      }
      moveListElement.scrollTop = moveListElement.scrollHeight;
    }

    function updateStatus() {
      const side = game.turn === "w" ? "du pupitre vert" : "du pupitre rouge";
      const aiTurn = opponentMode.value === "ai" && game.turn === "b";
      const checked = inCheck(game, game.turn);
      const moves = allLegalMoves(game, game.turn);
      turnLabel.textContent = aiTurn ? "L’IA réfléchit…" : "Au tour " + side;
      statusCard.classList.toggle("alert", checked);
      const draw = moves.length > 0 ? drawReason(game) : null;
      if (moves.length === 0) {
        statusText.textContent = checked
          ? "Échec et mat — le pupitre " + (game.turn === "w" ? "rouge" : "vert") + " gagne."
          : "Pat — la partie est nulle.";
        turnLabel.textContent = "Partie terminée";
      } else if (draw) {
        statusText.textContent = draw;
        turnLabel.textContent = "Partie terminée";
      } else {
        statusText.textContent = aiTurn
          ? "Le pupitre rouge analyse la position…"
          : checked ? "Échec ! Protégez la console centrale." : "À vous de jouer.";
      }
      document.getElementById("undo").disabled = undoStack.length === 0;
      moveCount.textContent = "Coup " + game.fullmove;
    }

    function onSquareClick(event) {
      if (!promotionDialog.hidden || (opponentMode.value === "ai" && game.turn === "b") || drawReason(game)) return;
      const row = Number(event.currentTarget.dataset.row);
      const col = Number(event.currentTarget.dataset.col);
      const piece = game.board[row][col];
      const move = selectedMoves.find(candidate => candidate.to.row === row && candidate.to.col === col);

      if (move) {
        if (move.promotion) {
          showPromotion(move);
        } else {
          makeMove(move);
        }
        return;
      }
      if (piece && piece.color === game.turn) {
        selected = { row, col };
        selectedMoves = legalMoves(game, row, col);
      } else {
        selected = null;
        selectedMoves = [];
      }
      render();
    }

    function showPromotion(move) {
      promotionOptions.replaceChildren();
      for (const type of PROMOTIONS) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "promotion-choice";
        const icon = document.createElement("span");
        icon.className = "piece-icon";
        icon.textContent = PIECES[type].icon;
        const name = document.createElement("span");
        name.className = "piece-name";
        name.textContent = PIECES[type].name;
        button.append(icon, name);
        button.setAttribute("aria-label", "Promouvoir en " + PIECES[type].name);
        button.addEventListener("click", () => {
          promotionDialog.hidden = true;
          makeMove({ ...move, promotionType: type });
        });
        promotionOptions.append(button);
      }
      promotionDialog.hidden = false;
      promotionOptions.querySelector("button").focus();
    }

    function makeMove(move) {
      const before = game;
      undoStack.push({ game: cloneGame(game), moveHistory: moveHistory.slice(), lastMove: lastMove && structuredClone(lastMove), counts: new Map(positionCounts) });
      const piece = before.board[move.from.row][move.from.col];
      const usedMove = move.promotion && !move.promotionType ? { ...move, promotionType: "q" } : move;
      const next = applyMove(before, usedMove);
      const nextMoves = allLegalMoves(next, next.turn);
      const check = inCheck(next, next.turn);
      const mate = check && nextMoves.length === 0;
      const captured = before.board[move.to.row][move.to.col] || move.enPassant;
      const quality = assessMove(before, usedMove, mate);
      const notation = before.fullmove + (piece.color === "w" ? "." : "…");
      const captureMark = captured ? "×" : "→";
      const suffix = mate ? "#" : check ? "+" : "";
      moveHistory.push({
        description: notation + " " + PIECES[piece.type].name + " " +
          squareName(move.from.row, move.from.col) + " " + captureMark + " " +
          squareName(move.to.row, move.to.col) + suffix,
        quality
      });
      lastMove = { from: move.from, to: move.to };
      game = next;
      const key = positionKey(game);
      positionCounts.set(key, (positionCounts.get(key) || 0) + 1);
      selected = null;
      selectedMoves = [];
      render();
      scheduleAiMove();
    }

    function scheduleAiMove() {
      if (aiTimer !== null) {
        clearTimeout(aiTimer);
        aiTimer = null;
      }
      if (opponentMode.value !== "ai" || game.turn !== "b" || drawReason(game)) return;
      aiTimer = setTimeout(() => {
        aiTimer = null;
        if (opponentMode.value !== "ai" || game.turn !== "b") return;
        const move = chooseAiMove();
        if (move) makeMove(move);
      }, 250);
    }

    opponentMode.addEventListener("change", () => {
      aiLevel.disabled = opponentMode.value !== "ai";
      selected = null;
      selectedMoves = [];
      render();
      scheduleAiMove();
    });

    aiLevel.addEventListener("change", () => {
      if (aiTimer !== null) scheduleAiMove();
    });

    document.getElementById("restart").addEventListener("click", () => {
      if (aiTimer !== null) clearTimeout(aiTimer);
      aiTimer = null;
      game = initialGame();
      selected = null;
      selectedMoves = [];
      lastMove = null;
      moveHistory = [];
      undoStack = [];
      positionCounts = new Map([[positionKey(game), 1]]);
      promotionDialog.hidden = true;
      render();
    });

    document.getElementById("undo").addEventListener("click", () => {
      if (aiTimer !== null) { clearTimeout(aiTimer); aiTimer = null; }
      if (!undoStack.length) return;
      // En mode IA, annuler aussi le coup précédent du joueur pour revenir à son tour.
      let snapshot = undoStack.pop();
      game = snapshot.game;
      moveHistory = snapshot.moveHistory;
      lastMove = snapshot.lastMove;
      positionCounts = snapshot.counts;
      if (opponentMode.value === "ai" && game.turn === "b" && undoStack.length) {
        snapshot = undoStack.pop();
        game = snapshot.game;
        moveHistory = snapshot.moveHistory;
        lastMove = snapshot.lastMove;
        positionCounts = snapshot.counts;
      }
      selected = null;
      selectedMoves = [];
      promotionDialog.hidden = true;
      render();
    });

    document.getElementById("flip").addEventListener("click", () => {
      flipped = !flipped;
      render();
    });

    aiLevel.disabled = opponentMode.value !== "ai";
    game = initialGame();
    positionCounts = new Map([[positionKey(game), 1]]);
    render();
