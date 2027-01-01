const assert = require('assert'), {rubber, project} = require('./static/motion.js');
assert(rubber(-100, 200) < 0 && rubber(-100, 200) > -100);  // resists, keeps direction
assert(rubber(1e9, 200) <= 200);                           // never passes the limit
assert(project(100, 0) === 100 && project(100, 1) > 500);   // a flick carries further
console.log('ok');
