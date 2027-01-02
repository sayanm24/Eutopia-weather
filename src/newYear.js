// The New Year loading screen's dates: 1 to 31 January, local time. Gone by itself on 1 February.
export const inNewYear = (now = new Date()) => now.getMonth() === 0
