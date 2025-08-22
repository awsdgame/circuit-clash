// Circuit Clash Game Script
// A simple multiplayer circuit connection game where players draw wires to connect their source to target cells.
    // Grid and game settings
    const cols = 10, rows = 8;
    const boardEl = document.getElementById('board');
    const scoreEl = document.getElementById('score');
    const timerEl = document.getElementById('timer');
    const log = document.getElementById('log');

    let playerScore = 0, cpuScore = 0;
    let roundTime = 60; // seconds
    let intervalId = null;

    // Cell state
    // each cell: {el, x,y, type: 'empty'|'playerSource'|'playerTarget'|'cpuSource'|'cpuTarget', wires: []}
    const grid = [];
    let selectedCell = null;

    // Simple map of sources/targets for each side (colors/naming)
    function makeGrid(){
      boardEl.style.gridTemplateColumns = `repeat(${cols},48px)`;
      grid.length = 0; boardEl.innerHTML='';
      for(let y=0;y<rows;y++){
        for(let x=0;x<cols;x++){
          const el = document.createElement('div'); el.className='cell';
          boardEl.appendChild(el);
          const cell = { el, x, y, type:'empty', wires:[] };
          el.addEventListener('click', ()=> onCellClick(cell));
          grid.push(cell);
        }
      }
    }

    // Helpers
    function idx(x,y){ return y*cols + x; }
    function getCell(x,y){ if(x<0||y<0||x>=cols||y>=rows) return null; return grid[idx(x,y)]; }

    function placeSpecials(){
      // Clear previous
      grid.forEach(c=>{ c.type='empty'; c.wires.length=0; c.el.classList.remove('source','target'); c.el.innerHTML=''; });
      // Player source left, target right (matching color group A)
      const py = Math.floor(rows/2) - 1; const sy = py; const ty = py+1;
      const ps = getCell(0, sy); ps.type='playerSource'; ps.el.classList.add('source'); ps.el.title='Player Source'; renderCell(ps,'A');
      const pt = getCell(cols-1, ty); pt.type='playerTarget'; pt.el.classList.add('target'); pt.el.title='Player Target'; renderCell(pt,'A');

      // CPU source top-right, target bottom-left (group B)
      const cs = getCell(cols-1, 0); cs.type='cpuSource'; cs.el.classList.add('source'); cs.el.title='CPU Source'; renderCell(cs,'B');
      const ct = getCell(0, rows-1); ct.type='cpuTarget'; ct.el.classList.add('target'); ct.el.title='CPU Target'; renderCell(ct,'B');
    }

    function renderCell(cell, group){
      // group 'A' green, 'B' blue
      if(cell.type.includes('Source')){
        cell.el.innerHTML = `<div style='font-size:12px;pointer-events:none'>${group}-S</div>`;
      } else if(cell.type.includes('Target')){
        cell.el.innerHTML = `<div style='font-size:12px;pointer-events:none'>${group}-T</div>`;
      } else { cell.el.innerHTML=''; }
    }

    function drawWire(fromCell,toCell,owner){
      // owner: 'player' or 'cpu'. We'll draw a simple SVG polyline inside target cell to represent a connection direction
      const fx = fromCell.x, fy = fromCell.y, tx = toCell.x, ty = toCell.y;
      // store wire on both
      const wire = { from:fromCell, to:toCell, owner };
      fromCell.wires.push(wire); toCell.wires.push(wire);
      // Visual: put arrow in the toCell
      const svg = createArrowSVG(fx,fy,tx,ty, owner);
      toCell.el.querySelectorAll('.wire').forEach(n=>n.remove());
      const wdiv = document.createElement('div'); wdiv.className='wire'; wdiv.appendChild(svg);
      toCell.el.appendChild(wdiv);
    }

    function createArrowSVG(fx,fy,tx,ty, owner){
      const dx = tx - fx, dy = ty - fy;
      // angle
      const ang = Math.atan2(dy, dx);
      const lineLen = Math.min(40, Math.hypot(dx,dy)*48);
      const color = owner==='player' ? '#7fffd4' : '#7fb3ff';
      const svgNS = 'http://www.w3.org/2000/svg';
      const svg = document.createElementNS(svgNS,'svg'); svg.setAttribute('viewBox','0 0 40 40');
      const g = document.createElementNS(svgNS,'g');
      g.setAttribute('transform',`translate(20,20) rotate(${ang*180/Math.PI})`);
      const line = document.createElementNS(svgNS,'rect'); line.setAttribute('x',-lineLen/2); line.setAttribute('y',-2); line.setAttribute('width',lineLen); line.setAttribute('height',4); line.setAttribute('fill',color);
      const head = document.createElementNS(svgNS,'polygon'); head.setAttribute('points','10,-6 16,0 10,6'); head.setAttribute('fill',color);
      g.appendChild(line); g.appendChild(head); svg.appendChild(g);
      return svg;
    }

    function onCellClick(cell){
      // If clicking a source to start selection
      if(cell.type==='playerSource'){ selectedCell = cell; log.textContent='Player: source selected. Click a target cell to connect.'; return; }
      if(selectedCell){
        // Only allow connecting from player's source to any empty cell or to enemy path but we'll check scoring after
        if(cell === selectedCell){ selectedCell = null; log.textContent='Selection cleared.'; return; }
        // Prevent same-cell wire or connecting to player's source again
        drawWire(selectedCell, cell, 'player');
        selectedCell = null; log.textContent='Wire placed.';
        checkConnections();
      }
    }

    // Check if a continuous path exists from source->target for each side using simple BFS on wire graph
    function checkConnections(){
      function bfs(startCell, targetType, owner){
        const q=[startCell]; const seen=new Set([startCell]);
        while(q.length){ const c=q.shift(); if(c.type===targetType) return true; for(const w of c.wires){ if(w.owner!==owner) continue; const other = (w.from===c)? w.to : w.from; if(!seen.has(other)){ seen.add(other); q.push(other); } } }
        return false;
      }
      const ps = grid.find(c=>c.type==='playerSource'); const pt = grid.find(c=>c.type==='playerTarget');
      const cs = grid.find(c=>c.type==='cpuSource'); const ct = grid.find(c=>c.type==='cpuTarget');
      if(bfs(ps, 'playerTarget', 'player')){ playerScore++; scoreElUpdate(); log.textContent='Player connected! Point awarded.'; resetRound(); }
      if(bfs(cs, 'cpuTarget', 'cpu')){ cpuScore++; scoreElUpdate(); log.textContent='CPU connected! Point awarded.'; resetRound(); }
    }

    function scoreElUpdate(){ scoreEl.textContent = `Player: ${playerScore}  •  CPU: ${cpuScore}`; }

    // CPU AI: periodically place wires towards its target trying to build shortest path
    function cpuThink(){
      const cs = grid.find(c=>c.type==='cpuSource'); const ct = grid.find(c=>c.type==='cpuTarget');
      // simple greedy: find neighbor cell closer to target and place wire from last placed or source
      const owned = new Set(grid.filter(c=> c.wires.some(w=>w.owner==='cpu')).map(c=>c));
      let from = cs;
      if(owned.size>0){ // pick last owned
        const last = [...owned].pop(); from = last;
      }
      // neighbors in 4 directions sorted by distance to target
      const neigh = [{dx:1,dy:0},{dx:-1,dy:0},{dx:0,dy:1},{dx:0,dy:-1}].map(d=> getCell(from.x+d.dx, from.y+d.dy)).filter(Boolean);
      neigh.sort((a,b)=> Math.hypot(a.x-ct.x,a.y-ct.y) - Math.hypot(b.x-ct.x,b.y-ct.y));
      // choose first that's not already connected from 'from'
      for(const n of neigh){ const exists = from.wires.some(w=> (w.to===n||w.from===n) && w.owner==='cpu'); if(!exists){ drawWire(from,n,'cpu'); break; } }
      checkConnections();
    }

    // Round & timer management
    function startRound(){
      makeGrid(); placeSpecials(); scoreElUpdate(); roundTime=60; timerEl.textContent=`Time: ${roundTime}s`;
      if(intervalId) clearInterval(intervalId);
      intervalId = setInterval(()=>{ roundTime--; timerEl.textContent=`Time: ${roundTime}s`; if(roundTime<=0){ clearInterval(intervalId); determineWinner(); } }, 1000);
      // CPU thinking interval
      cpuInterval = setInterval(cpuThink, 1200);
    }

    function resetRound(){
      if(intervalId) clearInterval(intervalId);
      clearInterval(cpuInterval);
      setTimeout(()=> startRound(), 800);
    }

    function determineWinner(){
      if(playerScore > cpuScore) log.textContent = `Round over — Player leads (${playerScore} to ${cpuScore})`;
      else if(cpuScore > playerScore) log.textContent = `Round over — CPU leads (${cpuScore} to ${playerScore})`;
      else log.textContent = `Round over — Draw (${playerScore} to ${cpuScore})`;
      // reset grid for new round
      setTimeout(()=>{ playerScore=0; cpuScore=0; scoreElUpdate(); startRound(); }, 2000);
    }

    // Init
    makeGrid(); placeSpecials(); startRound();
    document.getElementById('reset').addEventListener('click', ()=>{ resetRound(); });

    // Expose for debugging
    window.__circuitClash = { grid, cpuThink };
