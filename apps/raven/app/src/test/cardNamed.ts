// A poster on Requests by its title: its name for a screen reader goes on to say its day, its scores and its request.
export const cardNamed = (title: string): RegExp => new RegExp(`^${title}(,|$)`, 'u')
