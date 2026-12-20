// A line from a film, shown under the loading mark while a Raven or Wren page is on its way.
export type MovieQuote = {
  quote: string
  movie: string
  year: number
}

/**
 * The lines a loading screen draws from at random: famous film quotes in release order, no film
 * with more than three, worded as spoken on screen rather than as commonly misquoted.
 */
export const MOVIE_QUOTES = [
  {
    quote: "Wait a minute, wait a minute. You ain't heard nothin' yet!",
    movie: 'The Jazz Singer',
    year: 1927,
  },
  {
    quote: 'Listen to them. Children of the night. What music they make.',
    movie: 'Dracula',
    year: 1931,
  },
  { quote: "It's alive! It's alive!", movie: 'Frankenstein', year: 1931 },
  { quote: 'I want to be alone.', movie: 'Grand Hotel', year: 1932 },
  { quote: "Why don't you come up sometime and see me?", movie: 'She Done Him Wrong', year: 1933 },
  {
    quote: "Oh, no, it wasn't the airplanes. It was Beauty killed the Beast.",
    movie: 'King Kong',
    year: 1933,
  },
  {
    quote: "Toto, I've a feeling we're not in Kansas anymore.",
    movie: 'The Wizard of Oz',
    year: 1939,
  },
  { quote: "There's no place like home.", movie: 'The Wizard of Oz', year: 1939 },
  {
    quote: "I'll get you, my pretty, and your little dog too!",
    movie: 'The Wizard of Oz',
    year: 1939,
  },
  { quote: "Frankly, my dear, I don't give a damn.", movie: 'Gone with the Wind', year: 1939 },
  { quote: 'After all, tomorrow is another day!', movie: 'Gone with the Wind', year: 1939 },
  {
    quote: "Tell 'em to go out there with all they got and win just one for the Gipper.",
    movie: 'Knute Rockne, All American',
    year: 1940,
  },
  { quote: 'The stuff that dreams are made of.', movie: 'The Maltese Falcon', year: 1941 },
  { quote: 'Rosebud.', movie: 'Citizen Kane', year: 1941 },
  { quote: "Here's looking at you, kid.", movie: 'Casablanca', year: 1942 },
  {
    quote: 'Louis, I think this is the beginning of a beautiful friendship.',
    movie: 'Casablanca',
    year: 1942,
  },
  { quote: "We'll always have Paris.", movie: 'Casablanca', year: 1942 },
  {
    quote: "Oh, Jerry, don't let's ask for the moon. We have the stars.",
    movie: 'Now, Voyager',
    year: 1942,
  },
  {
    quote: "You know how to whistle, don't you, Steve? You just put your lips together and blow.",
    movie: 'To Have and Have Not',
    year: 1944,
  },
  {
    quote: 'Every time a bell rings, an angel gets his wings.',
    movie: "It's a Wonderful Life",
    year: 1946,
  },
  {
    quote: 'Remember, George: no man is a failure who has friends.',
    movie: "It's a Wonderful Life",
    year: 1946,
  },
  {
    quote:
      "Badges? We ain't got no badges! We don't need no badges! I don't have to show you any stinking badges!",
    movie: 'The Treasure of the Sierra Madre',
    year: 1948,
  },
  { quote: 'Made it, Ma! Top of the world!', movie: 'White Heat', year: 1949 },
  {
    quote: "All right, Mr. DeMille, I'm ready for my close-up.",
    movie: 'Sunset Boulevard',
    year: 1950,
  },
  { quote: "I am big! It's the pictures that got small.", movie: 'Sunset Boulevard', year: 1950 },
  {
    quote: "Fasten your seatbelts. It's going to be a bumpy night.",
    movie: 'All About Eve',
    year: 1950,
  },
  { quote: 'Stella! Hey, Stella!', movie: 'A Streetcar Named Desire', year: 1951 },
  {
    quote: 'Whoever you are, I have always depended on the kindness of strangers.',
    movie: 'A Streetcar Named Desire',
    year: 1951,
  },
  { quote: "We're all mad here.", movie: 'Alice in Wonderland', year: 1951 },
  { quote: 'Klaatu barada nikto.', movie: 'The Day the Earth Stood Still', year: 1951 },
  { quote: 'Shane. Shane. Come back!', movie: 'Shane', year: 1953 },
  {
    quote:
      "I coulda had class. I coulda been a contender. I could've been somebody, instead of a bum, which is what I am.",
    movie: 'On the Waterfront',
    year: 1954,
  },
  { quote: "Well, nobody's perfect.", movie: 'Some Like It Hot', year: 1959 },
  { quote: 'We all go a little mad sometimes.', movie: 'Psycho', year: 1960 },
  { quote: "I'm Spartacus!", movie: 'Spartacus', year: 1960 },
  { quote: 'Bond. James Bond.', movie: 'Dr. No', year: 1962 },
  { quote: 'A martini. Shaken, not stirred.', movie: 'Goldfinger', year: 1964 },
  { quote: 'No, Mr. Bond, I expect you to die!', movie: 'Goldfinger', year: 1964 },
  {
    quote: "Gentlemen, you can't fight in here! This is the War Room!",
    movie: 'Dr. Strangelove',
    year: 1964,
  },
  { quote: 'Practically perfect in every way.', movie: 'Mary Poppins', year: 1964 },
  { quote: "What we've got here is failure to communicate.", movie: 'Cool Hand Luke', year: 1967 },
  { quote: 'They call me Mister Tibbs!', movie: 'In the Heat of the Night', year: 1967 },
  {
    quote: "Mrs. Robinson, you're trying to seduce me. Aren't you?",
    movie: 'The Graduate',
    year: 1967,
  },
  {
    quote: 'I just want to say one word to you. Just one word. Plastics.',
    movie: 'The Graduate',
    year: 1967,
  },
  {
    quote: 'Take your stinking paws off me, you damned dirty ape!',
    movie: 'Planet of the Apes',
    year: 1968,
  },
  {
    quote: "I'm sorry, Dave. I'm afraid I can't do that.",
    movie: '2001: A Space Odyssey',
    year: 1968,
  },
  { quote: "They're coming to get you, Barbara!", movie: 'Night of the Living Dead', year: 1968 },
  { quote: "I'm walking here! I'm walking here!", movie: 'Midnight Cowboy', year: 1969 },
  { quote: "Love means never having to say you're sorry.", movie: 'Love Story', year: 1970 },
  {
    quote: 'So shines a good deed in a weary world.',
    movie: 'Willy Wonka & the Chocolate Factory',
    year: 1971,
  },
  {
    quote: 'You get nothing! You lose! Good day, sir!',
    movie: 'Willy Wonka & the Chocolate Factory',
    year: 1971,
  },
  {
    quote: "You've got to ask yourself one question: Do I feel lucky? Well, do ya, punk?",
    movie: 'Dirty Harry',
    year: 1971,
  },
  { quote: "I'm gonna make him an offer he can't refuse.", movie: 'The Godfather', year: 1972 },
  { quote: 'Leave the gun. Take the cannoli.', movie: 'The Godfather', year: 1972 },
  {
    quote: "It's not personal, Sonny. It's strictly business.",
    movie: 'The Godfather',
    year: 1972,
  },
  { quote: 'Soylent Green is people!', movie: 'Soylent Green', year: 1973 },
  { quote: 'The power of Christ compels you!', movie: 'The Exorcist', year: 1973 },
  { quote: "Forget it, Jake. It's Chinatown.", movie: 'Chinatown', year: 1974 },
  {
    quote: 'Keep your friends close, but your enemies closer.',
    movie: 'The Godfather Part II',
    year: 1974,
  },
  { quote: 'Walk this way.', movie: 'Young Frankenstein', year: 1974 },
  { quote: "You're gonna need a bigger boat.", movie: 'Jaws', year: 1975 },
  { quote: "'Tis but a scratch.", movie: 'Monty Python and the Holy Grail', year: 1975 },
  {
    quote: 'We are the knights who say... Ni!',
    movie: 'Monty Python and the Holy Grail',
    year: 1975,
  },
  { quote: "You talkin' to me?", movie: 'Taxi Driver', year: 1976 },
  {
    quote: "I'm as mad as hell, and I'm not going to take this anymore!",
    movie: 'Network',
    year: 1976,
  },
  { quote: 'Yo, Adrian!', movie: 'Rocky', year: 1976 },
  { quote: 'May the Force be with you.', movie: 'Star Wars', year: 1977 },
  { quote: "Help me, Obi-Wan Kenobi. You're my only hope.", movie: 'Star Wars', year: 1977 },
  { quote: 'I find your lack of faith disturbing.', movie: 'Star Wars', year: 1977 },
  { quote: 'Tell me about it, stud.', movie: 'Grease', year: 1978 },
  {
    quote: 'Fat, drunk, and stupid is no way to go through life, son.',
    movie: 'Animal House',
    year: 1978,
  },
  { quote: 'I love the smell of napalm in the morning.', movie: 'Apocalypse Now', year: 1979 },
  { quote: 'The horror... the horror...', movie: 'Apocalypse Now', year: 1979 },
  { quote: "He's not the Messiah, he's a very naughty boy!", movie: 'Life of Brian', year: 1979 },
  { quote: 'No, I am your father.', movie: 'The Empire Strikes Back', year: 1980 },
  { quote: 'Do. Or do not. There is no try.', movie: 'The Empire Strikes Back', year: 1980 },
  { quote: 'Never tell me the odds!', movie: 'The Empire Strikes Back', year: 1980 },
  { quote: "I am serious. And don't call me Shirley.", movie: 'Airplane!', year: 1980 },
  { quote: 'Looks like I picked the wrong week to quit smoking.', movie: 'Airplane!', year: 1980 },
  { quote: "Here's Johnny!", movie: 'The Shining', year: 1980 },
  { quote: "Snakes. Why'd it have to be snakes?", movie: 'Raiders of the Lost Ark', year: 1981 },
  {
    quote: "It's not the years, honey. It's the mileage.",
    movie: 'Raiders of the Lost Ark',
    year: 1981,
  },
  { quote: 'Release the Kraken!', movie: 'Clash of the Titans', year: 1981 },
  { quote: 'E.T. phone home.', movie: 'E.T. the Extra-Terrestrial', year: 1982 },
  { quote: "They're here!", movie: 'Poltergeist', year: 1982 },
  {
    quote: 'All those moments will be lost in time, like tears in rain.',
    movie: 'Blade Runner',
    year: 1982,
  },
  {
    quote: 'The needs of the many outweigh the needs of the few.',
    movie: 'Star Trek II: The Wrath of Khan',
    year: 1982,
  },
  { quote: "It's a trap!", movie: 'Return of the Jedi', year: 1983 },
  { quote: 'Say hello to my little friend!', movie: 'Scarface', year: 1983 },
  { quote: 'Go ahead, make my day.', movie: 'Sudden Impact', year: 1983 },
  { quote: "You'll shoot your eye out, kid.", movie: 'A Christmas Story', year: 1983 },
  { quote: 'Stay gold, Ponyboy.', movie: 'The Outsiders', year: 1983 },
  { quote: "I'll be back.", movie: 'The Terminator', year: 1984 },
  { quote: 'Come with me if you want to live.', movie: 'The Terminator', year: 1984 },
  { quote: "Don't cross the streams.", movie: 'Ghostbusters', year: 1984 },
  {
    quote: "Ray, when someone asks you if you're a god, you say yes!",
    movie: 'Ghostbusters',
    year: 1984,
  },
  { quote: 'Wax on, wax off.', movie: 'The Karate Kid', year: 1984 },
  {
    quote: 'Fortune and glory, kid. Fortune and glory.',
    movie: 'Indiana Jones and the Temple of Doom',
    year: 1984,
  },
  { quote: 'These go to eleven.', movie: 'This Is Spinal Tap', year: 1984 },
  {
    quote: "Roads? Where we're going, we don't need roads.",
    movie: 'Back to the Future',
    year: 1985,
  },
  { quote: 'Hey, you guys!', movie: 'The Goonies', year: 1985 },
  { quote: 'Goonies never say die!', movie: 'The Goonies', year: 1985 },
  {
    quote: 'Does Barry Manilow know you raid his wardrobe?',
    movie: 'The Breakfast Club',
    year: 1985,
  },
  { quote: 'I feel the need... the need for speed!', movie: 'Top Gun', year: 1986 },
  { quote: 'Talk to me, Goose.', movie: 'Top Gun', year: 1986 },
  { quote: 'Game over, man! Game over!', movie: 'Aliens', year: 1986 },
  {
    quote:
      "Life moves pretty fast. If you don't stop and look around once in a while, you could miss it.",
    movie: "Ferris Bueller's Day Off",
    year: 1986,
  },
  { quote: 'Bueller? Bueller?', movie: "Ferris Bueller's Day Off", year: 1986 },
  { quote: 'There can be only one!', movie: 'Highlander', year: 1986 },
  { quote: 'Be afraid. Be very afraid.', movie: 'The Fly', year: 1986 },
  { quote: 'Inconceivable!', movie: 'The Princess Bride', year: 1987 },
  {
    quote: 'Hello. My name is Inigo Montoya. You killed my father. Prepare to die.',
    movie: 'The Princess Bride',
    year: 1987,
  },
  { quote: 'As you wish.', movie: 'The Princess Bride', year: 1987 },
  { quote: 'Nobody puts Baby in a corner.', movie: 'Dirty Dancing', year: 1987 },
  { quote: 'Snap out of it!', movie: 'Moonstruck', year: 1987 },
  { quote: 'Greed, for lack of a better word, is good.', movie: 'Wall Street', year: 1987 },
  { quote: 'Get to the chopper!', movie: 'Predator', year: 1987 },
  { quote: 'May the Schwartz be with you!', movie: 'Spaceballs', year: 1987 },
  { quote: "Dead or alive, you're coming with me.", movie: 'RoboCop', year: 1987 },
  { quote: 'Good morning, Vietnam!', movie: 'Good Morning, Vietnam', year: 1987 },
  { quote: 'Now I have a machine gun. Ho ho ho.', movie: 'Die Hard', year: 1988 },
  { quote: 'Welcome to the party, pal!', movie: 'Die Hard', year: 1988 },
  { quote: 'Beetlejuice, Beetlejuice, Beetlejuice!', movie: 'Beetlejuice', year: 1988 },
  { quote: "I'm not bad. I'm just drawn that way.", movie: 'Who Framed Roger Rabbit', year: 1988 },
  { quote: "I'm an excellent driver.", movie: 'Rain Man', year: 1988 },
  { quote: "I'll have what she's having.", movie: 'When Harry Met Sally...', year: 1989 },
  { quote: 'If you build it, he will come.', movie: 'Field of Dreams', year: 1989 },
  { quote: "Is this heaven? No, it's Iowa.", movie: 'Field of Dreams', year: 1989 },
  {
    quote: 'Carpe diem. Seize the day, boys. Make your lives extraordinary.',
    movie: 'Dead Poets Society',
    year: 1989,
  },
  { quote: "I'm Batman.", movie: 'Batman', year: 1989 },
  { quote: 'Ever dance with the devil in the pale moonlight?', movie: 'Batman', year: 1989 },
  {
    quote: 'X never, ever marks the spot.',
    movie: 'Indiana Jones and the Last Crusade',
    year: 1989,
  },
  { quote: 'He chose... poorly.', movie: 'Indiana Jones and the Last Crusade', year: 1989 },
  { quote: 'Nobody calls me chicken.', movie: 'Back to the Future Part II', year: 1989 },
  {
    quote: 'Be excellent to each other. And party on, dudes!',
    movie: "Bill & Ted's Excellent Adventure",
    year: 1989,
  },
  { quote: 'Keep the change, ya filthy animal.', movie: 'Home Alone', year: 1990 },
  {
    quote: "Funny how? I mean, funny like I'm a clown? I amuse you?",
    movie: 'Goodfellas',
    year: 1990,
  },
  {
    quote: 'Just when I thought I was out, they pull me back in.',
    movie: 'The Godfather Part III',
    year: 1990,
  },
  { quote: 'Big mistake. Big. Huge.', movie: 'Pretty Woman', year: 1990 },
  { quote: "I'm your number one fan.", movie: 'Misery', year: 1990 },
  {
    quote:
      'A census taker once tried to test me. I ate his liver with some fava beans and a nice Chianti.',
    movie: 'The Silence of the Lambs',
    year: 1991,
  },
  {
    quote: 'Well, Clarice, have the lambs stopped screaming?',
    movie: 'The Silence of the Lambs',
    year: 1991,
  },
  { quote: 'Hasta la vista, baby.', movie: 'Terminator 2: Judgment Day', year: 1991 },
  { quote: 'Bangarang!', movie: 'Hook', year: 1991 },
  { quote: "You can't handle the truth!", movie: 'A Few Good Men', year: 1992 },
  { quote: "There's no crying in baseball!", movie: 'A League of Their Own', year: 1992 },
  { quote: 'Party on, Wayne!', movie: "Wayne's World", year: 1992 },
  { quote: 'Phenomenal cosmic powers! Itty bitty living space.', movie: 'Aladdin', year: 1992 },
  { quote: 'Life, uh, finds a way.', movie: 'Jurassic Park', year: 1993 },
  { quote: 'Okay, campers, rise and shine!', movie: 'Groundhog Day', year: 1993 },
  { quote: "You're killing me, Smalls!", movie: 'The Sandlot', year: 1993 },
  { quote: 'Heroes get remembered, but legends never die.', movie: 'The Sandlot', year: 1993 },
  {
    quote: 'Whoever saves one life saves the world entire.',
    movie: "Schindler's List",
    year: 1993,
  },
  {
    quote: "Feel the rhythm! Feel the rhyme! Get on up, it's bobsled time!",
    movie: 'Cool Runnings',
    year: 1993,
  },
  {
    quote:
      "Mama always said life was like a box of chocolates. You never know what you're gonna get.",
    movie: 'Forrest Gump',
    year: 1994,
  },
  { quote: 'Run, Forrest, run!', movie: 'Forrest Gump', year: 1994 },
  { quote: 'Get busy living, or get busy dying.', movie: 'The Shawshank Redemption', year: 1994 },
  {
    quote: 'Hope is a good thing, maybe the best of things, and no good thing ever dies.',
    movie: 'The Shawshank Redemption',
    year: 1994,
  },
  { quote: "Zed's dead, baby. Zed's dead.", movie: 'Pulp Fiction', year: 1994 },
  { quote: 'They call it a Royale with Cheese.', movie: 'Pulp Fiction', year: 1994 },
  { quote: 'Hakuna matata. It means no worries.', movie: 'The Lion King', year: 1994 },
  {
    quote:
      'Oh yes, the past can hurt. But the way I see it, you can either run from it, or learn from it.',
    movie: 'The Lion King',
    year: 1994,
  },
  { quote: "I'm not even supposed to be here today!", movie: 'Clerks', year: 1994 },
  { quote: 'Alrighty then!', movie: 'Ace Ventura: Pet Detective', year: 1994 },
  { quote: "So you're telling me there's a chance!", movie: 'Dumb and Dumber', year: 1994 },
  { quote: 'Houston, we have a problem.', movie: 'Apollo 13', year: 1995 },
  {
    quote: "They may take our lives, but they'll never take our freedom!",
    movie: 'Braveheart',
    year: 1995,
  },
  { quote: 'Every man dies, not every man really lives.', movie: 'Braveheart', year: 1995 },
  { quote: 'To infinity and beyond!', movie: 'Toy Story', year: 1995 },
  { quote: 'Reach for the sky!', movie: 'Toy Story', year: 1995 },
  { quote: "What's in the box?", movie: 'Se7en', year: 1995 },
  {
    quote: "The greatest trick the devil ever pulled was convincing the world he didn't exist.",
    movie: 'The Usual Suspects',
    year: 1995,
  },
  { quote: 'As if!', movie: 'Clueless', year: 1995 },
  { quote: "That'll do, pig. That'll do.", movie: 'Babe', year: 1995 },
  { quote: 'Show me the money!', movie: 'Jerry Maguire', year: 1996 },
  { quote: 'You had me at hello.', movie: 'Jerry Maguire', year: 1996 },
  { quote: 'You complete me.', movie: 'Jerry Maguire', year: 1996 },
  { quote: "What's your favorite scary movie?", movie: 'Scream', year: 1996 },
  { quote: 'Today we celebrate our Independence Day!', movie: 'Independence Day', year: 1996 },
  { quote: "I'm the king of the world!", movie: 'Titanic', year: 1997 },
  { quote: "I'll never let go, Jack. I'll never let go.", movie: 'Titanic', year: 1997 },
  { quote: "It's not your fault.", movie: 'Good Will Hunting', year: 1997 },
  { quote: 'Yeah, baby, yeah!', movie: 'Austin Powers: International Man of Mystery', year: 1997 },
  { quote: 'The Dude abides.', movie: 'The Big Lebowski', year: 1998 },
  {
    quote: "Yeah, well, you know, that's just, like, your opinion, man.",
    movie: 'The Big Lebowski',
    year: 1998,
  },
  { quote: 'Earn this.', movie: 'Saving Private Ryan', year: 1998 },
  {
    quote:
      "Good morning, and in case I don't see ya, good afternoon, good evening, and good night!",
    movie: 'The Truman Show',
    year: 1998,
  },
  {
    quote: 'The flower that blooms in adversity is the most rare and beautiful of all.',
    movie: 'Mulan',
    year: 1998,
  },
  { quote: 'There is no spoon.', movie: 'The Matrix', year: 1999 },
  {
    quote:
      'You take the red pill, you stay in Wonderland, and I show you how deep the rabbit hole goes.',
    movie: 'The Matrix',
    year: 1999,
  },
  {
    quote: 'The first rule of Fight Club is: you do not talk about Fight Club.',
    movie: 'Fight Club',
    year: 1999,
  },
  { quote: 'The things you own end up owning you.', movie: 'Fight Club', year: 1999 },
  { quote: 'I see dead people.', movie: 'The Sixth Sense', year: 1999 },
  {
    quote: "I'm also just a girl, standing in front of a boy, asking him to love her.",
    movie: 'Notting Hill',
    year: 1999,
  },
  { quote: 'I believe you have my stapler.', movie: 'Office Space', year: 1999 },
  { quote: "I'm tired, boss.", movie: 'The Green Mile', year: 1999 },
  { quote: 'Are you not entertained?', movie: 'Gladiator', year: 2000 },
  {
    quote:
      'My name is Maximus Decimus Meridius, and I will have my vengeance, in this life or the next.',
    movie: 'Gladiator',
    year: 2000,
  },
  { quote: 'What we do in life echoes in eternity.', movie: 'Gladiator', year: 2000 },
  { quote: 'Wilson!', movie: 'Cast Away', year: 2000 },
  { quote: 'Left side! Strong side!', movie: 'Remember the Titans', year: 2000 },
  { quote: 'Ogres are like onions.', movie: 'Shrek', year: 2001 },
  {
    quote: 'You shall not pass!',
    movie: 'The Lord of the Rings: The Fellowship of the Ring',
    year: 2001,
  },
  {
    quote: 'One does not simply walk into Mordor.',
    movie: 'The Lord of the Rings: The Fellowship of the Ring',
    year: 2001,
  },
  {
    quote: 'All we have to decide is what to do with the time that is given to us.',
    movie: 'The Lord of the Rings: The Fellowship of the Ring',
    year: 2001,
  },
  { quote: "You're a wizard, Harry.", movie: "Harry Potter and the Sorcerer's Stone", year: 2001 },
  {
    quote: 'It does not do to dwell on dreams and forget to live.',
    movie: "Harry Potter and the Sorcerer's Stone",
    year: 2001,
  },
  {
    quote: 'Put that thing back where it came from or so help me!',
    movie: 'Monsters, Inc.',
    year: 2001,
  },
  { quote: 'What is this? A center for ants?', movie: 'Zoolander', year: 2001 },
  { quote: "What, like it's hard?", movie: 'Legally Blonde', year: 2001 },
  { quote: 'My precious.', movie: 'The Lord of the Rings: The Two Towers', year: 2002 },
  {
    quote: "Po-tay-toes! Boil 'em, mash 'em, stick 'em in a stew.",
    movie: 'The Lord of the Rings: The Two Towers',
    year: 2002,
  },
  { quote: 'With great power comes great responsibility.', movie: 'Spider-Man', year: 2002 },
  {
    quote: 'Ohana means family. Family means nobody gets left behind or forgotten.',
    movie: 'Lilo & Stitch',
    year: 2002,
  },
  { quote: 'Dobby is a free elf!', movie: 'Harry Potter and the Chamber of Secrets', year: 2002 },
  {
    quote: 'My friends, you bow to no one.',
    movie: 'The Lord of the Rings: The Return of the King',
    year: 2003,
  },
  {
    quote: "I can't carry it for you, but I can carry you!",
    movie: 'The Lord of the Rings: The Return of the King',
    year: 2003,
  },
  { quote: 'Just keep swimming.', movie: 'Finding Nemo', year: 2003 },
  { quote: 'Son of a nutcracker!', movie: 'Elf', year: 2003 },
  { quote: 'To me, you are perfect.', movie: 'Love Actually', year: 2003 },
  { quote: "You're tearing me apart, Lisa!", movie: 'The Room', year: 2003 },
  { quote: 'Oh, hi, Mark.', movie: 'The Room', year: 2003 },
  { quote: 'On Wednesdays we wear pink.', movie: 'Mean Girls', year: 2004 },
  {
    quote: "Stop trying to make fetch happen. It's not going to happen.",
    movie: 'Mean Girls',
    year: 2004,
  },
  { quote: "She doesn't even go here!", movie: 'Mean Girls', year: 2004 },
  { quote: "I'm kind of a big deal.", movie: 'Anchorman: The Legend of Ron Burgundy', year: 2004 },
  {
    quote: 'Well, that escalated quickly.',
    movie: 'Anchorman: The Legend of Ron Burgundy',
    year: 2004,
  },
  { quote: 'No capes!', movie: 'The Incredibles', year: 2004 },
  { quote: "If you're a bird, I'm a bird.", movie: 'The Notebook', year: 2004 },
  {
    quote:
      'Happiness can be found even in the darkest of times, if one only remembers to turn on the light.',
    movie: 'Harry Potter and the Prisoner of Azkaban',
    year: 2004,
  },
  { quote: 'Vote for Pedro.', movie: 'Napoleon Dynamite', year: 2004 },
  {
    quote: 'If you can dodge a wrench, you can dodge a ball.',
    movie: 'Dodgeball: A True Underdog Story',
    year: 2004,
  },
  { quote: 'Great moments are born from great opportunity.', movie: 'Miracle', year: 2004 },
  {
    quote: "It's not who I am underneath, but what I do that defines me.",
    movie: 'Batman Begins',
    year: 2005,
  },
  {
    quote: 'Why do we fall? So we can learn to pick ourselves up.',
    movie: 'Batman Begins',
    year: 2005,
  },
  {
    quote: 'So this is how liberty dies... with thunderous applause.',
    movie: 'Star Wars: Episode III - Revenge of the Sith',
    year: 2005,
  },
  { quote: 'I wish I knew how to quit you.', movie: 'Brokeback Mountain', year: 2005 },
  { quote: 'This is Sparta!', movie: '300', year: 2006 },
  {
    quote: "If you ain't first, you're last.",
    movie: 'Talladega Nights: The Ballad of Ricky Bobby',
    year: 2006,
  },
  { quote: 'Florals? For spring? Groundbreaking.', movie: 'The Devil Wears Prada', year: 2006 },
  {
    quote: "I'm just one stomach flu away from my goal weight.",
    movie: 'The Devil Wears Prada',
    year: 2006,
  },
  {
    quote:
      "It ain't about how hard you hit. It's about how hard you can get hit and keep moving forward.",
    movie: 'Rocky Balboa',
    year: 2006,
  },
  { quote: 'Anyone can cook.', movie: 'Ratatouille', year: 2007 },
  { quote: 'I drink your milkshake!', movie: 'There Will Be Blood', year: 2007 },
  {
    quote: "What's the most you ever lost on a coin toss?",
    movie: 'No Country for Old Men',
    year: 2007,
  },
  { quote: 'Why so serious?', movie: 'The Dark Knight', year: 2008 },
  {
    quote: 'You either die a hero, or you live long enough to see yourself become the villain.',
    movie: 'The Dark Knight',
    year: 2008,
  },
  { quote: 'Some men just want to watch the world burn.', movie: 'The Dark Knight', year: 2008 },
  { quote: 'I am Iron Man.', movie: 'Iron Man', year: 2008 },
  { quote: "I don't want to survive. I want to live.", movie: 'WALL-E', year: 2008 },
  {
    quote:
      'Yesterday is history, tomorrow is a mystery, but today is a gift. That is why it is called the present.',
    movie: 'Kung Fu Panda',
    year: 2008,
  },
  { quote: 'What I do have are a very particular set of skills.', movie: 'Taken', year: 2008 },
  { quote: 'Adventure is out there!', movie: 'Up', year: 2009 },
  { quote: 'Squirrel!', movie: 'Up', year: 2009 },
  { quote: 'I see you.', movie: 'Avatar', year: 2009 },
  { quote: "Ooh, that's a bingo!", movie: 'Inglourious Basterds', year: 2009 },
  { quote: 'Let the wild rumpus start!', movie: 'Where the Wild Things Are', year: 2009 },
  {
    quote: "You mustn't be afraid to dream a little bigger, darling.",
    movie: 'Inception',
    year: 2010,
  },
  {
    quote: "A million dollars isn't cool. You know what's cool? A billion dollars.",
    movie: 'The Social Network',
    year: 2010,
  },
  { quote: "It's so fluffy!", movie: 'Despicable Me', year: 2010 },
  { quote: 'I can do this all day.', movie: 'Captain America: The First Avenger', year: 2011 },
  { quote: 'Always.', movie: 'Harry Potter and the Deathly Hallows: Part 2', year: 2011 },
  { quote: 'You is kind. You is smart. You is important.', movie: 'The Help', year: 2011 },
  { quote: 'How can you not be romantic about baseball?', movie: 'Moneyball', year: 2011 },
  { quote: "That's my secret, Captain. I'm always angry.", movie: 'The Avengers', year: 2012 },
  { quote: 'I volunteer as tribute!', movie: 'The Hunger Games', year: 2012 },
  { quote: 'May the odds be ever in your favor.', movie: 'The Hunger Games', year: 2012 },
  { quote: 'Some people are worth melting for.', movie: 'Frozen', year: 2013 },
  { quote: 'Sell me this pen.', movie: 'The Wolf of Wall Street', year: 2013 },
  { quote: "Look at me. I'm the captain now.", movie: 'Captain Phillips', year: 2013 },
  { quote: 'I am Groot.', movie: 'Guardians of the Galaxy', year: 2014 },
  {
    quote:
      'We used to look up at the sky and wonder at our place in the stars. Now we just look down and worry about our place in the dirt.',
    movie: 'Interstellar',
    year: 2014,
  },
  {
    quote:
      "People keep asking if I'm back, and I haven't really had an answer. But now, yeah, I'm thinking I'm back!",
    movie: 'John Wick',
    year: 2014,
  },
  { quote: 'Everything is awesome!', movie: 'The Lego Movie', year: 2014 },
  {
    quote: 'There are no two words in the English language more harmful than good job.',
    movie: 'Whiplash',
    year: 2014,
  },
  {
    quote:
      'Sometimes it is the people no one imagines anything of who do the things no one can imagine.',
    movie: 'The Imitation Game',
    year: 2014,
  },
  {
    quote:
      "Just because someone stumbles and loses their way, it doesn't mean they're lost forever.",
    movie: 'X-Men: Days of Future Past',
    year: 2014,
  },
  { quote: 'Witness me!', movie: 'Mad Max: Fury Road', year: 2015 },
  { quote: 'I live, I die, I live again!', movie: 'Mad Max: Fury Road', year: 2015 },
  { quote: 'Take her to the moon for me. Okay?', movie: 'Inside Out', year: 2015 },
  { quote: 'Rebellions are built on hope.', movie: 'Rogue One: A Star Wars Story', year: 2016 },
  { quote: 'People love what other people are passionate about.', movie: 'La La Land', year: 2016 },
  { quote: "It's called a hustle, sweetheart.", movie: 'Zootopia', year: 2016 },
  { quote: "You're welcome!", movie: 'Moana', year: 2016 },
  { quote: 'We all float down here.', movie: 'It', year: 2017 },
  { quote: 'Remember me.', movie: 'Coco', year: 2017 },
  { quote: 'Wakanda forever!', movie: 'Black Panther', year: 2018 },
  {
    quote: 'Perfectly balanced, as all things should be.',
    movie: 'Avengers: Infinity War',
    year: 2018,
  },
  { quote: 'Anyone can wear the mask.', movie: 'Spider-Man: Into the Spider-Verse', year: 2018 },
  { quote: 'I love you 3000.', movie: 'Avengers: Endgame', year: 2019 },
  { quote: 'Avengers... assemble.', movie: 'Avengers: Endgame', year: 2019 },
  {
    quote: 'You know what kind of plan never fails? No plan at all.',
    movie: 'Parasite',
    year: 2019,
  },
  { quote: 'Fear is the mind-killer.', movie: 'Dune', year: 2021 },
  { quote: "It's not the plane, it's the pilot.", movie: 'Top Gun: Maverick', year: 2022 },
  {
    quote: 'In another life, I would have really liked just doing laundry and taxes with you.',
    movie: 'Everything Everywhere All at Once',
    year: 2022,
  },
  {
    quote: 'The only thing I do know is that we have to be kind. Please, be kind.',
    movie: 'Everything Everywhere All at Once',
    year: 2022,
  },
  {
    quote: "I want to be part of the people that make meaning, not the thing that's made.",
    movie: 'Barbie',
    year: 2023,
  },
  { quote: 'Now I am become Death, the destroyer of worlds.', movie: 'Oppenheimer', year: 2023 },
] as const satisfies readonly MovieQuote[]

// What a loading screen shows: the line with typographic apostrophes, and the film and year under it.
export type LoadingQuote = {
  line: string
  credit: string
}

type PickLoadingQuoteOptions = {
  // A number in [0, 1), as Math.random gives; a test passes its own to pin the pick.
  random?: () => number
}

const STRAIGHT_APOSTROPHE = /'/g
const TYPOGRAPHIC_APOSTROPHE = '\u2019'
const CREDIT_SEPARATOR = ' \u00b7 '

const typeset = (text: string): string => text.replace(STRAIGHT_APOSTROPHE, TYPOGRAPHIC_APOSTROPHE)

// One quote at random, set for the screen; a loading screen picks once and holds it.
export const pickLoadingQuote = ({
  random = Math.random,
}: PickLoadingQuoteOptions = {}): LoadingQuote => {
  const index = Math.min(MOVIE_QUOTES.length - 1, Math.floor(random() * MOVIE_QUOTES.length))
  const { quote, movie, year } = MOVIE_QUOTES[index] ?? MOVIE_QUOTES[0]
  return { line: typeset(quote), credit: `${typeset(movie)}${CREDIT_SEPARATOR}${year}` }
}
