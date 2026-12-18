module.exports=function(file){switch(file){
case 'light-12.png':return require('./partlight-12-0')
case 'plate-13.png':return require('./partplate-13-0')+require('./partplate-13-168000')
case 'light-14.png':return require('./partlight-14-0')+require('./partlight-14-168000')
case 'plate-15.png':return require('./partplate-15-0')+require('./partplate-15-168000')
case 'light-16.png':return require('./partlight-16-0')
case 'plate-17.png':return require('./partplate-17-0')+require('./partplate-17-168000')
case 'light-18.png':return require('./partlight-18-0')
case 'brake-21.jpg':return require('./partbrake-21-0')
case 'brake-22.jpg':return require('./partbrake-22-0')
default:throw Error('未知素材 '+file)}}
