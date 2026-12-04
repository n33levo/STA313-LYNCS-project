// One fixed colour per census metropolitan area, shared by every page and chart.
// Each passes 4.5:1 contrast on the page background so it also works for labels.
// Unselected areas stay grey; the comparison area keeps its dashed / hollow marks.
window.AREA_COLOURS = {
  '505': '#5b2a86', // Ottawa-Gatineau (Ontario)
  '521': '#00798c', // Kingston
  '529': '#66730a', // Peterborough
  '532': '#b5306b', // Oshawa
  '535': '#1d3f8f', // Toronto
  '537': '#7c5a1e', // Hamilton
  '539': '#c0392b', // St. Catharines-Niagara
  '541': '#1a7f3c', // Kitchener-Cambridge-Waterloo
  '543': '#a34b2d', // Brantford
  '550': '#7a5c99', // Guelph
  '555': '#2166ac', // London
  '559': '#8e3d8a', // Windsor
  '568': '#b45309', // Barrie
  '580': '#5a5f63', // Greater Sudbury
  '595': '#3f6650', // Thunder Bay
  'outside': '#7a4b3a' // Belleville
};
window.areaHue = id => window.AREA_COLOURS[id] || '#62645e';
