// Public reference-to-link resolver. No scripture text, personal notes or network fetch.
// Official Gospel Library link syntax: /study/scriptures/{collection}/{book}/{chapter}?lang=eng&id=pN#pN
const collections={
 ot:'Genesis|gen;Exodus|ex;Leviticus|lev;Numbers|num;Deuteronomy|deut;Joshua|josh;Judges|judg;Ruth|ruth;1 Samuel|1-sam;2 Samuel|2-sam;1 Kings|1-kgs;2 Kings|2-kgs;1 Chronicles|1-chr;2 Chronicles|2-chr;Ezra|ezra;Nehemiah|neh;Esther|esth;Job|job;Psalms|ps|Psalm;Proverbs|prov;Ecclesiastes|eccl;Song of Solomon|song;Isaiah|isa;Jeremiah|jer;Lamentations|lam;Ezekiel|ezek;Daniel|dan;Hosea|hosea;Joel|joel;Amos|amos;Obadiah|obad;Jonah|jonah;Micah|micah;Nahum|nahum;Habakkuk|hab;Zephaniah|zeph;Haggai|hag;Zechariah|zech;Malachi|mal',
 nt:'Matthew|matt;Mark|mark;Luke|luke;John|john;Acts|acts;Romans|rom;1 Corinthians|1-cor;2 Corinthians|2-cor;Galatians|gal;Ephesians|eph;Philippians|philip;Colossians|col;1 Thessalonians|1-thes;2 Thessalonians|2-thes;1 Timothy|1-tim;2 Timothy|2-tim;Titus|titus;Philemon|philem;Hebrews|heb;James|james;1 Peter|1-pet;2 Peter|2-pet;1 John|1-jn;2 John|2-jn;3 John|3-jn;Jude|jude;Revelation|rev',
 bofm:'1 Nephi|1-ne;2 Nephi|2-ne;Jacob|jacob;Enos|enos;Jarom|jarom;Omni|omni;Words of Mormon|w-of-m;Mosiah|mosiah;Alma|alma;Helaman|hel;3 Nephi|3-ne;4 Nephi|4-ne;Mormon|morm;Ether|ether;Moroni|moro',
 'dc-testament':'Doctrine and Covenants|dc|D&C|D and C|D C',
 pgp:'Moses|moses;Abraham|abr;Joseph Smith—Matthew|js-m|Joseph Smith Matthew|JS Matthew;Joseph Smith—History|js-h|Joseph Smith History|JS History;Articles of Faith|a-of-f|AoF|A of F'
};
const norm=s=>s.toLowerCase().replace(/[.\s–—-]+/g,'');
const books=new Map();for(const [collection,rows] of Object.entries(collections))for(const row of rows.split(';')){const [name,slug,...aliases]=row.split('|');for(const alias of [name,slug,...aliases])books.set(norm(alias),{name,slug,collection})}
export function scriptureReference(input){
 const m=String(input).trim().match(/^(.+?)\s+(\d{1,3})(?:\s*:\s*(\d{1,3})(?:\s*[-–]\s*(\d{1,3}))?)?$/);if(!m)return null;
 const book=books.get(norm(m[1]));if(!book)return null;let chapter=+m[2],first=m[3]?+m[3]:null,last=m[4]?+m[4]:first;
 if(!first&&['Enos','Jarom','Omni','Words of Mormon','4 Nephi','Obadiah','Philemon','2 John','3 John','Jude','Joseph Smith—Matthew','Joseph Smith—History','Articles of Faith'].includes(book.name)){first=last=chapter;chapter=1}
 if(chapter<1||first===0||last<first)return null;
 const reference=book.name+' '+chapter+(first?':'+first+(last>first?'–'+last:''):'');
 const url='https://www.churchofjesuschrist.org/study/scriptures/'+book.collection+'/'+book.slug+'/'+chapter+'?lang=eng'+(first?'&id=p'+first+(last>first?'-p'+last:'')+'#p'+first:'');
 return {reference,url};
}
