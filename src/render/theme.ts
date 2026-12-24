export interface Theme {
  name: string;
  skyTop: string;
  skyLow: string;
  road: [string, string];
  edge: string;
  side: string;
  warn: string;
  pit: string[];
}
export const THEMES: Theme[] = [
  {
    name: 'Bubblegum Bay', skyTop: '#149cf5', skyLow: '#c4f1ff', road: ['#ff7fbf', '#ff9bcf'], edge: '#ffffff', side: '#c93a86',
    warn: '#fff04a', pit: ['#ffd23f', '#2bb8ff', '#ff8ac6', '#ffffff', '#5ee0b0'],
  },
  {
    name: 'Tangerine Heights', skyTop: '#ff6a3d', skyLow: '#ffe3a1', road: ['#3a2bc4', '#4b3ce0'], edge: '#ffe14d', side: '#23178a',
    warn: '#ff5fa8', pit: ['#ff8a3d', '#ffc83d', '#ff5f7e', '#fff0c2', '#8a5cf0'],
  },
  {
    name: 'Grape Soda Falls', skyTop: '#5b2be0', skyLow: '#ffb3e2', road: ['#fff0b8', '#ffdf7a'], edge: '#ff4f9a', side: '#d99a1f',
    warn: '#00c8e0', pit: ['#8f5bff', '#ff7ac8', '#c9a2ff', '#4bd1ff', '#ffffff'],
  },
  {
    name: 'Limeade Loop', skyTop: '#4fce5d', skyLow: '#f1ffb8', road: ['#1560f0', '#2f7bff'], edge: '#ffffff', side: '#0a3aa0',
    warn: '#ffd400', pit: ['#b7ef3f', '#ffe34d', '#38c77a', '#ffffff', '#ff9a4d'],
  },
];
