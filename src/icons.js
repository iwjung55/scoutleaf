const icons={
  replay:'M4 5v6h6M4 11a8.5 8.5 0 1 1 1.2 6',
  play:'M21.5 12A9.5 9.5 0 1 1 2.5 12 9.5 9.5 0 0 1 21.5 12ZM10 8.6l5 3.4-5 3.4Z',
  x:'M5 5l14 14M5 19 19 5',chev:'M6 9l6 6 6-6',
  house:'M3 21V9l9-6 9 6v12H3ZM9 21V11h6v10M3 10h18',
  calendar:'M4 5h16v16H4zM8 3v4m8-4v4M4 10h16',
  paper:'M6 3h9l4 4v14H5V3zM14 3v5h5M9 12h6m-6 4h6',
  check:'M5 12l4 4L19 6', leaf:'M20 3C18 7 8 2 5 10c-2 5 2 9 6 9C18 19 22 13 20 3ZM3 21l11-11',
  rise:'M3 18l7-7 4 4 7-9M15 6h6v6',fall:'M3 6l7 7 4-4 7 9m-6 0h6v-6',
  bug:'M10 6 7 3M14 6l3-3M7 11H3M7 16l-4 2M17 11h4M17 16l4 2M12 10v10M7 10q0-5 5-5t5 5v5a5 5 0 0 1-10 0Zm0 0h10',

  arrow:'M3 12h18M14 5l7 7-7 7',left:'M15 5l-7 7 7 7',right:'M9 5l7 7-7 7',
  magnify:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0m-2 5 6 6M7 10h6m-3-3v6',
  scan:'M3 8V5a2 2 0 0 1 2-2h3m8 0h3a2 2 0 0 1 2 2v3m0 8v3a2 2 0 0 1-2 2h-3m-8 0H5a2 2 0 0 1-2-2v-3M3 12h18',
  photo:'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM3 17l5-5 4 4 4-5 5 5M16 7a1 1 0 1 1-2 0 1 1 0 1 1 2 0',
  camera:'M5 6h2l2-3h6l2 3h3a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2ZM16.5 13a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0',
  focus:'M12 2v4m0 12v4M2 12h4m12 0h4m-2 0a8 8 0 1 0-16 0 8 8 0 1 0 16 0M13 12a1 1 0 1 0-2 0 1 1 0 1 0 2 0',
  menu:'M3 7h18M3 16h18',lock:'M5 10h14v11H5ZM8 10V7a4 4 0 0 1 8 0v3m-4 4v3',
  chart:'M4 3v17h17M8 15l5-6 3 3 5-7',
  upload:'M4 15v5h16v-5M12 15V3M7 8l5-5 5 5',down:'M4 16v5h16v-5M12 15V3M7 10l5 5 5-5',
  undo:'M3 10h11a6 6 0 0 1 0 12h-2M9 4l-6 6 6 6',
  eye:'M2 12C7 2 17 2 22 12 17 22 7 22 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  hide:'M3 3l18 18M8 6q8-3 14 6l-3 4m-4 2Q8 21 2 12l3-4',
  plus:'M4 12h16M12 4v16',minus:'M4 12h16',edit:'M3 21l1-5L17 3l4 4L8 20 3 21Zm11-15 4 4',
  trash:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7'
}
const svg=k=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+icons[k]+'"/></svg>'
Object.assign(icons,{
 journal:'M5 4a2 2 0 0 1 2-2h12v17H7a2 2 0 0 0 0 4h12M5 21V4m4 3h6',
 guide:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5Q17 3 12 6Zm0 0v14',
 reset:'M4 4v6h6M4 10a8.3 8.3 0 1 1 .5 6',
 grid:'M3 3h18v18H3zM3 9h18M3 15h18M9 3v18M15 3v18',
 soil:'M2 7l10-5 10 5-10 5Zm0 5 10 5 10-5M2 17l10 5 10-5',
 play:'M6 4.5Q6 3 7.5 4l12 7Q21 12 19.5 13l-12 7Q6 21 6 19.5Z',
 reduce:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6M7 10h6',
 sliders:'M3 7h5m4 0h9M3 17h9m4 0h5M12 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M16 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
 pin:'M12 22S4.5 15 4.5 9a7.5 7.5 0 0 1 15 0C19.5 15 12 22 12 22ZM15 9a3 3 0 1 1-6 0 3 3 0 1 1 6 0'
})
Object.assign(icons,{
 back:'M20 12H4M11 5l-7 7 7 7', image:icons.photo,zoom:icons.magnify, download:icons.down,
 print:'M6 9V3h12v6M6 17H3V9h18v8h-3M6 14h12v7H6zM17 11h1',
 dots:'M4 12h.1m7.9 0h.1m7.9 0h.1',expand:'M8 3H3v5M16 3h5v5M8 21H3v-5M16 21h5v-5',
 clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 6v6l4 2',
 downArrow:'M12 3v18M5 14l7 7 7-7'
})
globalThis.ico=name=>`<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.65"><path d="${icons[name]||''}"/></svg>`
