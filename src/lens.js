;(function () {
  'use strict'

  // Both entry points use the model's training scale. Detect before JPEG compression.
  async function classify(canvas, ctx, signal) {
    const pixels = () => ctx.getImageData(0, 0, canvas.width, canvas.height)
    const engine = document.querySelector('#detector')?.textContent
    // The offline file carries its own worker source. Only the image buffer
    // crosses the worker boundary, and it is released when the scan finishes.
    if (engine && typeof Worker !== 'undefined') {
      let worker, url, timeout, abort
      try {
        const code = engine + '\n;self.onmessage = ({data:{pixels,weights}}) => {\n' +
          'const scan=Whitefly.propose(pixels.data,pixels.width,pixels.height);' +
          'const marks=scan.overflow||scan.coverage<.27?[]:Whitefly.predict(scan,weights);' +
          'postMessage({marks,coverage:scan.coverage,overflow:scan.overflow})}'
        url = URL.createObjectURL(new Blob([code],{type:'text/javascript'}))
        worker = new Worker(url)
        return await new Promise((resolve,reject)=>{
          worker.onmessage = e => resolve(e.data)
          worker.onerror = e => {e.preventDefault();reject(new Error('Worker unavailable'))}
          abort = () => reject(new Error('Scan cancelled'))
          signal?.addEventListener('abort',abort,{once:true})
          timeout = setTimeout(abort, 12000)
          const photo = pixels()
          worker.postMessage({pixels:photo,weights:globalThis.weights},[photo.data.buffer])
        })
      } catch (err) {
        if (signal?.aborted) throw err
        // Restricted browsers can use the same model on the main thread.
      } finally {
        clearTimeout(timeout)
        if (abort) signal?.removeEventListener('abort',abort)
        worker?.terminate()
        if (url) URL.revokeObjectURL(url)
      }
    }
    const photo = pixels()
    const result = Whitefly.propose(photo.data, photo.width, photo.height)
    const marks = result.overflow || result.coverage<.27 ? [] : Whitefly.predict(result,weights)
    return {marks, coverage:result.coverage, overflow:result.overflow}
  }

  const overflowWarning = 'Too many overlapping specks for a reliable scan.'
  async function scan(img, signal, region) {
    // Crop in original pixels, before scaling. Display zoom never changes a scan.
    const [sx,sy,w,h] = region || [0,0,img.naturalWidth,img.naturalHeight]
    const scale = 2048 / Math.max(w, h)
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(w * scale))
    canvas.height = Math.max(1, Math.round(h * scale))
    const ctx = canvas.getContext('2d', {willReadFrequently: true})
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, sx, sy, w, h, 0, 0, canvas.width, canvas.height)
    const result = globalThis.Whitefly && globalThis.weights ? await classify(canvas, ctx, signal) : null
    // Keep small photos at their native resolution after inference. Reopening
    // a confirmed crop must still respect the same minimum photo size.
    if (scale > 1) {
      canvas.width = w
      canvas.height = h
      ctx.drawImage(img, sx, sy, w, h, 0, 0, w, h)
    }
    if (!result) {
      return {canvas, marks: [], warning:'Automatic counting is unavailable. Count by hand.', manual:true}
    }
    if (result.coverage < .27 || result.overflow || Math.min(w, h) < 140) {
      const warning = result.overflow ? overflowWarning
        : result.coverage < .27 ? 'No clear yellow card found. Crop to one card or try a closer photo.'
        : 'This photo is too small for a reliable scan.'
      return {canvas, marks: [], warning, manual: true}
    }
    const marks = result.marks.map(({x,y}) => [x,y])
    const warning = Math.max(w,h) < 1200 ? 'Small photo. Check closely for missed insects.' : ''
    return {canvas, marks, warning, manual: false}
  }

  const clamp = (n, min, max) => Math.max(min, Math.min(n,max))

  // Visit adjacent sections in a snake pattern. A little overlap keeps
  // insects on the seams visible, including along the edges of the photo.
  function sectionAt(ratio, index, density) {
    const aspect = Math.max(ratio,1/ratio)
    const long = density || clamp(Math.round(2*aspect),3,4)
    const short = Math.max(1,Math.round(long/aspect))
    const [cols,rows] = ratio > 1 ? [long,short] : [short,long]
    const row = Math.floor(index/cols)
    const col = row%2 ? cols-1-index%cols : index%cols
    const step = .87
    const across = 1+step*(cols-1), down = 1+step*(rows-1)
    const zoom = Math.max(across,down)
    return {index,cols,rows,col,row,zoom,sx:across/zoom,sy:down/zoom,
      center:[(col*step+.5)/across,(row*step+.5)/down]}
  }

  function cropCard(host, img, apply) {
    const controller = new AbortController()
    const dialog = document.createElement('dialog')
    const width = img.naturalWidth, height = img.naturalHeight
    const corners = ['Top left','Top right','Bottom left','Bottom right']
    dialog.className = 'lens-crop-dialog'
    dialog.setAttribute('aria-labelledby','lens-crop-title')
    dialog.innerHTML = `
      <h2 id="lens-crop-title">Crop to card</h2>
      <p id="lens-crop-help">Drag the corners to fit one whole card. Tap the photo or use the arrow keys to adjust.</p>
      <div class="lens-crop-well">
        <div class="lens-crop-photo" style="--ratio:${width/height}">
          <div class="lens-shade"><div class="lens-selection"></div></div>
          ${corners.map((name,i) => `<button type="button" class="lens-corner" data-corner="${i}"
            aria-label="${name} corner" aria-describedby="lens-crop-help lens-crop-size"></button>`).join('')}
        </div>
      </div>
      <div id="lens-crop-size" role="status"></div>
      <div class="lens-crop-actions">
        <button type="button" class="lens-reset">${ico('reset')} Reset</button>
        <button type="button" class="lens-cancel">Cancel</button>
        <button type="button" class="btn primary lens-apply">Rescan card ${ico('scan')}</button>
      </div>`
    host.append(dialog)
    const photo = dialog.querySelector('.lens-crop-photo')
    const box = dialog.querySelector('.lens-selection')
    const handles = [...dialog.querySelectorAll('.lens-corner')]
    const status = dialog.querySelector('#lens-crop-size')
    const reset = dialog.querySelector('.lens-reset'), submit = dialog.querySelector('.lens-apply')
    img.alt = 'Original trap photo'
    img.draggable = false
    photo.prepend(img)

    // Edges are normalized so rotation and resizing preserve the selection.
    let edges = [.1,.1,.9,.9], drag, busy = false
    const corner = i => [i%2*2, i<2 ? 1 : 3]
    function region() {
      const [l,t,r,b] = edges.map((v,i) => Math.round(v*(i%2 ? height : width)))
      return [l,t,r-l,b-t]
    }
    function draw() {
      const pct = v => v*100+'%'
      const [l,t,r,b] = edges
      box.style.inset = [t,1-r,1-b,l].map(pct).join(' ')
      handles.forEach((el,i) => {
        const [a,c] = corner(i)
        el.style.left = pct(edges[a])
        el.style.top = pct(edges[c])
        el.setAttribute('aria-label',corners[i]+' corner, '+Math.round(edges[a]*100)+'% from left, '+Math.round(edges[c]*100)+'% from top')
      })
      const [,,w,h] = region()
      const invalid = !w || !h || Math.max(w,h) > 4*Math.min(w,h)
      submit.disabled = invalid
      status.textContent = invalid ? 'This crop is too narrow.' : `${w} × ${h} px`
    }
    function move(i,u,v) {
      const [a,b] = corner(i)
      const dx = Math.min(.3, 36/photo.clientWidth), dy = Math.min(.3, 36/photo.clientHeight)
      edges[a] = a ? clamp(u,edges[0]+dx,1) : clamp(u,0,edges[2]-dx)
      edges[b] = b===3 ? clamp(v,edges[1]+dy,1) : clamp(v,0,edges[3]-dy)
      draw()
    }
    handles.forEach((handle,i) => {
      handle.onkeydown = e => {
        const delta = {ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key]
        if (!delta || busy) return
        e.preventDefault()
        const [a,b] = corner(i), step = e.shiftKey ? .05 : .005
        move(i,edges[a]+delta[0]*step,edges[b]+delta[1]*step)
      }
    })
    photo.onpointerdown = e => {
      if (busy || drag || e.button !== 0) return
      const rect = photo.getBoundingClientRect()
      const x = (e.clientX-rect.left)/rect.width, y = (e.clientY-rect.top)/rect.height
      const i = e.target.hasAttribute('data-corner') ? Number(e.target.dataset.corner) :
        Number(x > (edges[0]+edges[2])/2) + 2*Number(y > (edges[1]+edges[3])/2)
      const [a,b] = corner(i)
      drag = {id:e.pointerId,rect,i,dx:edges[a]-x,dy:edges[b]-y}
      photo.setPointerCapture(e.pointerId)
      if (!e.target.hasAttribute('data-corner')) {
        drag.dx = drag.dy = 0
        move(i,x,y)
      }
    }
    photo.onpointermove = e => {
      if (busy || drag?.id !== e.pointerId) return
      const {i,rect,dx,dy} = drag
      move(i,(e.clientX-rect.left)/rect.width+dx,(e.clientY-rect.top)/rect.height+dy)
    }
    photo.onpointerup = photo.onpointercancel = photo.onlostpointercapture = e => {
      if (drag?.id === e.pointerId) drag = null
    }
    function close() {
      controller.abort()
      dialog.close()
      dialog.remove()
    }
    dialog.oncancel = e => { e.preventDefault(); close() }
    dialog.querySelector('.lens-cancel').onclick = close
    reset.onclick = () => { edges = [0,0,1,1]; draw() }
    submit.onclick = async () => {
      busy = submit.disabled = reset.disabled = true
      status.textContent = 'Checking the selected area…'
      const bounds = region()
      let next
      try { next = await scan(img,controller.signal,bounds) }
      catch {
        if (controller.signal.aborted) return
        busy = submit.disabled = reset.disabled = false
        status.textContent = 'Couldn’t rescan. Adjust the crop or cancel to count by hand.'
        return
      }
      if (controller.signal.aborted) return
      close()
      apply(next,bounds)
    }
    draw()
    dialog.showModal()
    return close
  }

  function mount(root, {file, initial, onConfirm, onReplace, onCancel}) {
    const controller = new AbortController()
    let disposed = false, release, url
    const find = name => root.querySelector('.lens-' + name)
    const button = (action, icon, label) =>
      '<button type="button" class="lens-' + action + '" title="' + label + '" aria-label="' + label + '">' + ico(icon) + '</button>'
    root.innerHTML = `
      <section class="lens">
        <div class="lens-nav">
          <button type="button" class="lens-back">${ico('back')} Back</button>
          <button type="button" class="lens-crop" hidden>${ico('scan')} Crop to card</button>
          <button type="button" class="lens-replace">${ico('camera')} Change photo</button>
        </div>
        <div class="lens-body">
          <div class="lens-progress" role="status"><span>Checking the card…</span></div>
        </div>
      </section>`
    find('back').onclick = onCancel
    find('replace').onclick = onReplace

    async function open() {
      const img = new Image()
      let data
      try {
        if (initial?.photo) img.src = initial.photo
        else if (typeof file === 'string') img.src = file
        else {
          if (file.size > 30 * 1024 * 1024) throw new RangeError('Choose a photo under 30 MB.')
          if (!/^image\/(jpeg|png|webp|heif|heic)$/i.test(file.type)) throw new RangeError('Choose a JPEG, PNG or WebP photo.')
          url = URL.createObjectURL(file)
          img.src = url
        }
        await img.decode()
        if (disposed) return
        if (Math.max(img.naturalWidth, img.naturalHeight) > 4 * Math.min(img.naturalWidth, img.naturalHeight)) {
          throw new RangeError('Crop the photo to one card and try again.')
        }
        data = initial?.photo
          ? {canvas:img, marks:initial.marks.slice(), manual:initial.manual ?? (initial.count !== initial.marks.length), warning:initial.warning || ''}
          : await scan(img,controller.signal)
        if (disposed) return
      } catch (err) {
        if (!disposed) {
          const progress = find('progress')
          progress.classList.add('lens-error')
          progress.querySelector('span').textContent = err instanceof RangeError ? err.message : 'Couldn’t read this photo. Try a JPEG, PNG or WebP image.'
          find('replace').focus({preventScroll:true})
        }
        return
      } finally {
        if (url) URL.revokeObjectURL(url)
        url = null
      }
      release = review(find('body'), img, data, initial, onConfirm)
    }
    open()
    return () => {
      disposed = true
      controller.abort()
      release?.()
      if (url) URL.revokeObjectURL(url)
    }

    function review(body, img, {canvas: source, marks, warning, manual}, saved, done) {
      body.innerHTML = `
        <div class="lens-media">
          <div class="lens-well">
            <button type="button" class="lens-frame" aria-label="Mark whiteflies on the photo" aria-describedby="lens-keys">
              <canvas aria-hidden="true"></canvas><canvas aria-hidden="true"></canvas>
            </button>
          </div>
          <div class="lens-route" role="group" aria-label="Review in sections" hidden>
            <button type="button" class="lens-center" title="Recenter this section">
              <span class="lens-map" aria-hidden="true"></span>
              <span class="lens-position" role="status"></span>
            </button>
            ${button('prev','left','Previous section')}
            <button type="button" class="lens-next"></button>
            <button type="button" class="lens-overview">Full photo</button>
          </div>
          <div class="lens-tools">
            <div>
              <button type="button" class="lens-undo">${ico('undo')} Undo</button>
              <button type="button" class="lens-visibility"></button>
            </div>
            <div>
              ${button('out', 'minus', 'Zoom out')}
              <button type="button" class="lens-fit" aria-label="Fit entire photo" title="Fit entire photo">1×</button>
              ${button('in', 'plus', 'Zoom in')}
            </div>
          </div>
        </div>
        <div class="lens-review">
          <h1>Check the count</h1>
          <div class="lens-result">
            <output class="lens-number" aria-live="polite"></output>
            <input class="lens-input" aria-label="Manual whitefly count" inputmode="numeric" autocomplete="off" placeholder="0" maxlength="15">
            <span class="lens-unit"></span><span class="lens-art" aria-hidden="true">${globalThis.SKETCHES?.lens || ''}</span>
          </div>
          <p class="lens-warning"></p>
          <p class="lens-guide"></p>
          <button type="button" class="btn primary lens-confirm">Confirm count ${ico('arrow')}</button>
          <div class="lens-options">
            <button type="button" class="lens-sections">${ico('grid')} Review in sections</button>
            <button type="button" class="lens-toggle"></button>
          </div>
        </div>
        <div id="lens-keys">Move with arrow keys. Press Enter to add or remove a circle. Use the bracket keys to visit circles.</div>`

      const frame = find('frame'), input = find('input'), guide = find('guide')
      const undo = find('undo'), visibility = find('visibility'), confirm = find('confirm')
      const [image, ink] = [...frame.querySelectorAll('canvas')].map(el => el.getContext('2d'))
      const crop = find('crop'), fingers = new Map()
      const sections = find('sections'), route = find('route'), next = find('next'), prev = find('prev')
      // Layout preferences only. Freeze the grid for the photo as marks change.
      const densityForPhoto = () => warning === overflowWarning || marks.length >= 500 ? 7 : marks.length >= 100 ? 5 : 0
      let history = [], original, closeCrop, density = densityForPhoto()
      const startManual = manual, startCount = manual && saved ? String(saved.count) : ''
      const whole = [0,0,img.naturalWidth,img.naturalHeight]
      let bounds = whole
      let zoom = 1, x = 0, y = 0, w, h, shown = true, drag = false, start
      let section, cursor, selected = -1, animation
      const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches

      // x and y are the photo origin in CSS pixels. Marks always stay in image space.
      const ratio = () => (source.naturalWidth || source.width) / (source.naturalHeight || source.height)
      const photoWidth = () => w*zoom*(section?.sx ?? 1)
      const photoHeight = () => h*zoom*(section?.sy ?? 1)
      const minZoom = () => section ? 1/Math.min(section.sx,section.sy) : 1
      const maxZoom = 16
      function project([u,v]) { return [x + u*photoWidth(), y + v*photoHeight()] }
      function unproject([a,b]) { return [(a-x)/photoWidth(), (b-y)/photoHeight()] }
      function inView(a,b,r=0) { return a>=-r && b>=-r && a<=w+r && b<=h+r }
      function radius() {
        if (density) return clamp(Math.max(w,h)*.008,3.5,6) + (zoom-1)*.8
        return clamp(Math.max(w,h)*.014,7,12) + (zoom-1)*.45
      }

      function paint(progress = 1, first = 0) {
        ink.clearRect(0,0,w,h)
        if (manual || !shown) return
        const r = radius()
        ink.lineCap = 'round'
        marks.forEach((point,i) => {
          const [a,b] = project(point)
          if (!inView(a,b,r)) return
          const turn = i < first ? 1 : clamp(progress*3 - 2*(i-first)/Math.max(1,marks.length-first),0,1)
          if (!turn) return
          // Overshoot the join slightly, like a pencil circling a fleck in one stroke.
          const phase = point[0]*73
          ink.beginPath()
          ink.ellipse(a,b,r*1.04,r*.94,phase,phase,phase + turn*6.94)
          ink.strokeStyle = '#fffae7b3'
          ink.lineWidth = r < 6 ? 2 : 3.2
          ink.stroke()
          ink.strokeStyle = '#1f3026'
          ink.lineWidth = r < 6 ? 1.15 : 1.85
          ink.stroke()
        })
        if (cursor) {
          const [a,b] = project(cursor)
          ink.beginPath()
          ink.moveTo(a-9,b); ink.lineTo(a+9,b)
          ink.moveTo(a,b-9); ink.lineTo(a,b+9)
          ink.strokeStyle = '#fff'; ink.lineWidth = 4; ink.stroke()
          ink.strokeStyle = '#121714'; ink.lineWidth = 2; ink.stroke()
        }
      }
      function animate(first = 0) {
        cancelAnimationFrame(animation)
        if (reduced || !marks.length || manual || density) return paint()
        const began = performance.now(), duration = first ? 185 : 760
        function step(now) {
          const progress = (now-began)/duration
          paint(progress, first)
          if (progress < 1) animation = requestAnimationFrame(step)
        }
        step(began)
      }
      function render() {
        cancelAnimationFrame(animation)
        x = clamp(x, w-photoWidth(), 0)
        y = clamp(y, h-photoHeight(), 0)
        image.clearRect(0,0,w,h)
        // A close-up samples only the visible rectangle of the already decoded
        // photo. No full-size canvas, extra copy or change to the scan/export.
        if (zoom > 1) {
          const [left,top,width,height] = bounds
          const [u,v] = unproject([0,0])
          image.drawImage(img,left+u*width,top+v*height,w*width/photoWidth(),h*height/photoHeight(),0,0,w,h)
        } else image.drawImage(source,0,0,w,h)
        paint()
      }
      function size(center = w ? unproject([w/2,h/2]) : [.5,.5]) {
        w = frame.clientWidth
        h = frame.clientHeight
        if (!w || !h) return
        const pixelRatio = Math.min(devicePixelRatio,3)
        for (const ctx of [image, ink]) {
          ctx.canvas.width = Math.round(w*pixelRatio)
          ctx.canvas.height = Math.round(h*pixelRatio)
          ctx.setTransform(ctx.canvas.width/w,0,0,ctx.canvas.height/h,0,0)
        }
        x = w/2-center[0]*photoWidth()
        y = h/2-center[1]*photoHeight()
        render()
      }
      function refresh() {
        // A new photo or an edited review can be lost on a browser swipe.
        body.toggleAttribute('data-unsaved', !saved || !!original || !!history.length ||
          manual !== startManual || input.value !== startCount)
        const valid = !manual || (/^\d+$/.test(input.value) && +input.value <= 1000000)
        if (find('number').textContent !== String(marks.length)) find('number').textContent = marks.length
        find('number').hidden = manual
        input.hidden = !manual
        input.setAttribute('aria-invalid', !valid && !!input.value)
        frame.setAttribute('aria-label', manual ? 'Card photo' : 'Mark whiteflies on the photo')
        frame.setAttribute('aria-describedby', manual ? '' : 'lens-keys')
        input.style.width = Math.max(2.4, .62*input.value.length + .55)+'em'
        find('unit').textContent = (manual ? +input.value : marks.length) === 1 ? 'whitefly' : 'whiteflies'
        find('toggle').textContent = !manual ? 'Enter count by hand'
          : valid && +input.value && !marks.length ? 'Start circles from zero' : 'Count with circles'
        confirm.disabled = !valid
        const caution = warning !== overflowWarning && 'The scan can miss whiteflies on dense cards.'
        find('warning').textContent = [warning,caution].filter(Boolean).join(' ')
        frame.classList.toggle('lens-zoomed',zoom > 1)
        frame.classList.toggle('lens-muted',manual || !shown)
        undo.disabled = manual || !history.length
        visibility.disabled = manual
        const label = shown ? 'Hide' : 'Show'
        visibility.innerHTML = ico(shown ? 'eye' : 'hide') + ' ' + label
        visibility.setAttribute('aria-label',label + ' circles')
        find('in').disabled = zoom >= maxZoom
        find('out').disabled = zoom <= 1
        find('fit').textContent = +zoom.toFixed(1)+'×'
        guide.textContent = manual ? !valid && input.value ? 'Use a whole number from 0 to 1,000,000.'
          : section ? 'Sections overlap. Count each whitefly once and enter the total for the card.'
          : 'Enter your total for this card. Only the number will be used.'
          : !shown ? 'Circles are hidden. Show them to edit the count.'
          : section ? 'Sections overlap. Tap to edit circles. The total covers the whole card.'
          : density && marks.length ? 'Review in sections. Tap to add or remove circles.'
          : (marks.length ? 'Check uncircled spots too. Tap a circle to remove it or a missed whitefly to mark it.' :
            'Zoom in and check for missed whiteflies. Tap to mark them. If the card looks small, crop to the card.')
        if (zoom > 1) guide.textContent += ' Drag to pan.'
      }
      function edit(point, touch) {
        if (manual) return
        if (!shown) { shown = true; refresh(); paint(); return }
        const [a,b] = project(point)
        const r = radius()
        let near = r + (density || zoom >= 4 ? (touch ? 3 : 1) : (touch ? 7 : 3)), index = -1
        marks.forEach((mark,i) => {
          const [u,v] = project(mark)
          // Touch padding must not remove an invisible mark just beyond a seam.
          if (!inView(u,v,r)) return
          const distance = Math.hypot(u-a,v-b)
          if (distance < near) { index = i; near = distance }
        })
        history.push({index, mark:marks[index]})
        if (index === -1) marks.push(point)
        else marks.splice(index,1)
        selected = -1
        refresh()
        cancelAnimationFrame(animation)
        if (index === -1) animate(marks.length-1)
        else paint()
      }

      undo.onclick = () => {
        if (!history.length) return
        const {index,mark} = history.pop()
        if (index === -1) marks.pop()
        else marks.splice(index,0,mark)
        selected = -1
        shown = true
        refresh()
        render()
      }
      visibility.onclick = () => { shown = !shown; refresh(); render() }
      input.oninput = refresh
      if (manual && saved) input.value = saved.count
      find('toggle').onclick = () => {
        manual = !manual
        shown = true
        refresh()
        render()
        if (manual) input.focus()
      }
      confirm.onclick = () => done({
        photo:source === img ? saved.photo : source.toDataURL('image/jpeg',.9),
        count:manual ? Number(input.value) : marks.length,
        marks:manual ? [] : marks.slice(), confirmed:true, manual, warning
      })

      function setView(center) {
        cursor = null
        selected = -1
        fingers.clear()
        route.hidden = !section
        sections.hidden = !!section
        if (section) {
          const {cols,rows,col,row,index} = section
          const map = find('map')
          map.style.gridTemplateColumns = 'repeat('+cols+',1fr)'
          map.innerHTML = '<i></i>'.repeat(cols*rows)
          map.children[row*cols+col].className = 'current'
          find('position').textContent = (index+1)+' of '+cols*rows
          find('center').setAttribute('aria-label',`Recenter section ${index+1} of ${cols*rows}, row ${row+1}, column ${col+1}`)
          prev.disabled = index === 0
          const last = index+1 === cols*rows
          next.innerHTML = last ? 'Finish '+ico('check') : 'Next '+ico('right')
          next.setAttribute('aria-label',last ? 'Finish section review' : 'Next section')
        }
        // A square-ish viewport gives tall and wide cards the same usable detail.
        frame.style.setProperty('--ratio',section ? ratio()*section.sy/section.sx : ratio())
        refresh()
        size(center)
      }
      function visit(index) {
        section = sectionAt(ratio(),index,density)
        zoom = section.zoom
        setView(section.center)
      }
      function overview() {
        section = null
        zoom = 1
        setView([.5,.5])
        sections.focus({preventScroll:true})
      }
      sections.onclick = () => {
        visit(0)
        next.focus({preventScroll:true})
        find('media').scrollIntoView({block:'nearest'})
      }
      find('center').onclick = () => visit(section.index)
      prev.onclick = () => {
        visit(section.index-1)
        if (prev.disabled) next.focus({preventScroll:true})
      }
      next.onclick = () => section.index+1 < section.cols*section.rows ? visit(section.index+1) : overview()
      find('overview').onclick = overview

      function display(center) {
        body.classList.toggle('lens-crowded',!!density)
        crop.hidden = false
        crop.innerHTML = original ? ico('undo')+' Undo crop' : ico('scan')+' Crop to card'
        setView(center)
        animate()
      }
      crop.onclick = () => {
        if (original) {
          const {center,value} = original
          ;({source,marks,warning,manual,history,shown,zoom,section,density} = original)
          bounds = whole
          input.value = value
          original = null
          selected = -1
          display(center)
          return
        }
        closeCrop = cropCard(root.querySelector('.lens'),img,(next,region) => {
          original = {source,marks,warning,manual,history,shown,zoom,section,density,value:input.value,center:unproject([w/2,h/2])}
          ;({canvas:source,marks,warning,manual} = next)
          bounds = region
          density = densityForPhoto()
          section = null
          history = []
          selected = -1
          shown = true
          zoom = 1
          input.value = ''
          display([.5,.5])
        })
      }

      function magnify(value, from = [w/2,h/2], to = from) {
        const [u,v] = unproject(from)
        zoom = clamp(value,minZoom(),maxZoom)
        x = to[0] - u*photoWidth()
        y = to[1] - v*photoHeight()
        refresh()
        render()
      }
      find('in').onclick = () => magnify(zoom*2)
      find('out').onclick = () => section && zoom/2 < minZoom() ? overview() : magnify(zoom/2)
      find('fit').onclick = () => section ? overview() : magnify(1)

      function local(e) {
        const rect = frame.getBoundingClientRect()
        return [e.clientX-rect.left, e.clientY-rect.top]
      }
      function pinch() {
        const [[a,b],[c,d]] = fingers.values()
        return {center:[(a+c)/2,(b+d)/2], distance:Math.max(1,Math.hypot(a-c,b-d))}
      }
      frame.onpointerdown = e => {
        if (e.button !== 0 || fingers.size === 2) return
        cursor = null
        frame.setPointerCapture(e.pointerId)
        start = local(e)
        fingers.set(e.pointerId, start)
        drag = fingers.size > 1
      }
      frame.onpointermove = e => {
        const prev = fingers.get(e.pointerId)
        if (!prev) return
        const next = local(e)
        if (fingers.size === 2) {
          const old = pinch()
          fingers.set(e.pointerId,next)
          const current = pinch()
          magnify(zoom*current.distance/old.distance,old.center,current.center)
        } else if (drag || Math.hypot(next[0]-start[0],next[1]-start[1]) > 6) {
          drag = true
          fingers.set(e.pointerId,next)
          if (zoom > 1) {
            x += next[0]-prev[0]
            y += next[1]-prev[1]
            render()
          }
        }
      }
      frame.onlostpointercapture = frame.onpointercancel = e => fingers.delete(e.pointerId)
      frame.onpointerup = e => {
        if (!fingers.delete(e.pointerId)) return
        if (drag) {
          if (!fingers.size && section && zoom === 1) overview()
          return
        }
        const [u,v] = unproject(local(e))
        if (u >= 0 && u <= 1 && v >= 0 && v <= 1) edit([u,v], e.pointerType === 'touch')
      }
      frame.onfocus = () => {
        if (!fingers.size && frame.matches(':focus-visible')) {
          cursor = unproject([w/2,h/2])
          paint()
        }
      }
      frame.onblur = () => { cursor = null; paint() }
      frame.onclick = e => { if (!e.detail) edit(cursor || unproject([w/2,h/2])) }
      function visitCircle(step) {
        if (manual || !shown) return false
        let i = selected < 0 && step < 0 ? 0 : selected
        for (let n=0; n<marks.length; n++) {
          i = (i + step + marks.length) % marks.length
          if (section) {
            const [a,b] = project(marks[i])
            if (!inView(a,b)) continue
          }
          selected = i
          cursor = marks[i]
          return true
        }
        return false
      }
      frame.onkeydown = e => {
        const vector = {ArrowLeft:[-1,0], ArrowRight:[1,0], ArrowUp:[0,-1], ArrowDown:[0,1]}[e.key]
        if (vector) {
          const [a,b] = project(cursor || unproject([w/2,h/2])), step = e.shiftKey ? 32 : 4
          cursor = unproject([a+step*vector[0],b+step*vector[1]]).map(n => clamp(n,0,1))
        } else if (['[',']'].includes(e.key)) {
          e.preventDefault()
          if (!visitCircle(e.key === '[' ? -1 : 1)) return
          if (section) return paint()
        } else return
        e.preventDefault()
        const [a,b] = project(cursor)
        x += clamp(a,16,w-16)-a
        y += clamp(b,16,h-16)-b
        render()
      }
      const observer = new ResizeObserver(() => {
        if (w !== frame.clientWidth || h !== frame.clientHeight) size()
      })
      observer.observe(frame)
      display([.5,.5])
      return () => {
        closeCrop?.()
        cancelAnimationFrame(animation)
        observer.disconnect()
      }
    }
  }

  globalThis.Lens = {scan, mount}
})()
