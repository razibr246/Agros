// Equilibrium moisture content (EMC) of rough rice: the moisture, % wet basis, that paddy settles at in air of a given
// temperature and relative humidity. Copied by hand, unchanged, from Table D ("Rice Long Grain Equilibrium Moisture
// Content") and Table 1 (safe storage moisture) of Sadaka & Bautista, "Grain Drying Tools: Equilibrium Moisture Content
// Tables and Psychrometric Charts", University of Arkansas Cooperative Extension, FSA-1074. The table is for US long-grain
// rough rice; Bangladeshi varieties have not been measured against it, so the app calls the result an estimate (MODEL).
export const SOURCE = {
  title: 'Grain Drying Tools: Equilibrium Moisture Content Tables and Psychrometric Charts (FSA-1074), Table D and Table 1',
  org: 'University of Arkansas Division of Agriculture, Cooperative Extension Service',
  url: 'https://www.uaex.uada.edu/publications/pdf/FSA-1074.pdf',
  checked: '2026-12-14',
};

export const TEMPS_F = [35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100];
export const RHS = [25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90];

// Rows follow TEMPS_F, columns follow RHS.
export const RICE_EMC = [
  [9.2, 10.1, 10.9, 11.7, 12.5, 13.3, 14.1, 14.9, 15.7, 16.6, 17.6, 18.6, 19.8, 21.3],
  [9.0, 9.9, 10.7, 11.5, 12.3, 13.0, 13.8, 14.6, 15.4, 16.3, 17.2, 18.2, 19.4, 20.9],
  [8.8, 9.7, 10.5, 11.2, 12.0, 12.8, 13.5, 14.3, 15.1, 15.9, 16.9, 17.9, 19.0, 20.5],
  [8.6, 9.5, 10.3, 11.0, 11.8, 12.5, 13.3, 14.0, 14.8, 15.7, 16.5, 17.5, 18.7, 20.1],
  [8.5, 9.3, 10.1, 10.8, 11.5, 12.3, 13.0, 13.8, 14.5, 15.4, 16.3, 17.2, 18.4, 19.8],
  [8.3, 9.1, 9.9, 10.6, 11.3, 12.1, 12.8, 13.5, 14.3, 15.1, 16.0, 16.9, 18.1, 19.5],
  [8.2, 8.9, 9.7, 10.4, 11.1, 11.9, 12.6, 13.3, 14.1, 14.9, 15.7, 16.7, 17.8, 19.2],
  [8.0, 8.8, 9.5, 10.3, 11.0, 11.7, 12.4, 13.1, 13.8, 14.6, 15.5, 16.4, 17.5, 18.9],
  [7.9, 8.7, 9.4, 10.1, 10.8, 11.5, 12.2, 12.9, 13.6, 14.4, 15.2, 16.2, 17.2, 18.6],
  [7.8, 8.5, 9.2, 9.9, 10.6, 11.3, 12.0, 12.7, 13.4, 14.2, 15.0, 15.9, 17.0, 18.3],
  [7.6, 8.4, 9.1, 9.8, 10.5, 11.1, 11.8, 12.5, 13.2, 14.0, 14.8, 15.7, 16.8, 18.1],
  [7.5, 8.3, 9.0, 9.6, 10.3, 11.0, 11.6, 12.3, 13.0, 13.8, 14.6, 15.5, 16.5, 17.8],
  [7.4, 8.1, 8.8, 9.5, 10.2, 10.8, 11.5, 12.2, 12.9, 13.6, 14.4, 15.3, 16.3, 17.6],
  [7.3, 8.0, 8.7, 9.4, 10.0, 10.7, 11.3, 12.0, 12.7, 13.4, 14.2, 15.1, 16.1, 17.4],
];

// Table 1, rough rice: safe moisture for one year, and for 30 to 60 days in warm and in cool weather.
export const SAFE_MC = { longTerm: 12, shortWarm: 12, shortCool: 14 };
