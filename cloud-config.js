/* Firebase 網頁設定。留 null 就是本機模式：全部功能照玩，不登入、不同步、沒有榜。
   設定值不是密碼，可以公開；真正的保護在 cloud/firestore.rules。做法見 README「學生帳號」。
   填法：window.CLOUD = { apiKey: '…', authDomain: '….firebaseapp.com', projectId: '…', appId: '…' }; */
window.CLOUD = { apiKey: 'AIzaSyBgOLcvNSihdkhSkChSNz5ui6_lR1_LJRo', authDomain: 'bell-raid.firebaseapp.com', projectId: 'bell-raid', appId: '1:528665445162:web:2902a95433e56b67879453' };
