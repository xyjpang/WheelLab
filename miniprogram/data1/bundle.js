module.exports=function(file){switch(file){
case 'plate-3.png':return require('./partplate-3-0')
case 'light-4.png':return require('./partlight-4-0')
case 'plate-5.png':return require('./partplate-5-0')
case 'light-6.png':return require('./partlight-6-0')
case 'plate-7.png':return require('./partplate-7-0')+require('./partplate-7-168000')
case 'light-8.png':return require('./partlight-8-0')
case 'brake-23.jpg':return require('./partbrake-23-0')
case 'brake-24.jpg':return require('./partbrake-24-0')
case 'plate-9.png':return require('./partplate-9-0')+require('./partplate-9-168000')
case 'light-10.png':return require('./partlight-10-0')+require('./partlight-10-168000')
case 'plate-11.png':return require('./partplate-11-0')+require('./partplate-11-168000')
default:throw Error('未知素材 '+file)}}
