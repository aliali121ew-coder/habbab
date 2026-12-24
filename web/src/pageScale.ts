// How much smaller the page is drawn on a screen narrower than 360px (fitNarrowScreens in
// public/theme.js), 1 everywhere else. Positions read from the screen (getBoundingClientRect,
// clientY, innerWidth) are divided by it before they are written to a style.
export const pageScale = () => Number.parseFloat(document.documentElement.style.getPropertyValue('zoom')) || 1;
