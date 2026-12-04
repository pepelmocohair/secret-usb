// ゲームのデータ（マップと文章）。文章を直すときはこのファイルだけ触ればいい。
// 投げ銭（note のチップ）を受け付ける記事のURL。ここ1か所を差し替えれば、
// ゲーム画面の下のリンクと、終わりの画面のリンクと、公開版の README に反映される。
// 空のままなら、投げ銭リンクは出さない。
var TIP_URL = "";

// 地下室のマップ（20×15マス、1マス16px）
//  # 壁  p ポスター  w 小窓  R サーバーラック  L 洗濯物  C CRT端末の机
//  T 暗号通信端末  D 引き出しの机  b 空きビン  o 靴下  S ソファ  B 請求書
//  K 冷蔵庫  E 地上への階段  . 床
var BASEMENT_MAP = [
  "#####p######w#######",
  "#RR..............LL#",
  "#RR..............LL#",
  "#..................#",
  "#..CCT.....DD......#",
  "#..................#",
  "#...b..........o...#",
  "#..........b.......#",
  "#..................#",
  "#.SSS.B........K...#",
  "#..................#",
  "#..................#",
  "#.b................#",
  "#................E.#",
  "####################"
];

var PLAYER_START = { x: 3, y: 5, dir: "up" };

// 廃サーバー「銀行前広場」のマップ（20×15マス、1マス16px）
//  H 建物の壁（色あせた漆喰）  B 銀行の建物  G 銀行の扉  F 噴水
//  t 木（板ポリゴン2枚）  l 街灯  n 掲示板  x テクスチャの欠けた床（歩ける）
//  E ログアウトの光  . 石畳
//  1 ねおち兵長  2 露店のモチ屋  3 †漆黒の翼†  4 ギルマス・ホタル
var PLAZA_MAP = [
  "HHHHHHHBBBBBBHHHHHHH",
  "HHHHHHHBBBBBBHHHHHHH",
  "Hl.....BBGGBB.....lH",
  "H.........4........H",
  "H.x................H",
  "H....2.....FF......H",
  "H.n........FF...x..H",
  "H..................H",
  "H.t..........1...t.H",
  "H....xx............H",
  "H........3.........H",
  "Hl................lH",
  "H..t.............x.H",
  "H........E.........H",
  "HHHHHHHHHHHHHHHHHHHH"
];

var PLAZA_START = { x: 9, y: 12, dir: "up" };

// 同居の家のマップ（20×15マス、1マス16px。左が家の中、右が庭）
//  # 壁  n 台所の窓  K 冷蔵庫  k 流しとコンロ  c 棚（本が数冊と、古いCDが一枚）
//  t 食卓（椅子2脚つき）  L 洗濯かごと畳む台  S ソファ  M 仕事の机（モニターが並ぶ）
//  x 段ボール箱  G 玄関の扉  d 庭へのガラス戸（通れる）
//  , 庭の芝生（通れる）  p 植木鉢  f 庭の柵  . 床
var HOUSE_MAP = [
  "##nn#######fffffffff",
  "#Kkk...ccc.#,,,,,,,f",
  "#..........#,,,,p,,f",
  "#..tt......#,,,,,,,f",
  "#..tt......d,,,,,,,f",
  "#..........#,,,,,,,f",
  "#####.######,,p,,,,f",
  "#LL........#,,,,,,,f",
  "#..........#,,,,,,,f",
  "#.SSS......#,,,,,,,f",
  "#..........#,,,,,p,f",
  "#MM........#,,,,,,,f",
  "#........x.#,,,,,,,f",
  "#..........#,,,,,,,f",
  "#####GG#####ffffffff"
];

// 調べたときの文章。配列の順に1つずつ出す（最後まで行ったら最初に戻る）。
// 1つの文章の中の "|" はページ送り。
var TEXTS = {
  p: [
    "色あせたポスターが貼ってある。|「1998 ジャズ・ナイト」。|客は3人だったらしい。",
    "ポスターの裏を見た。|もっと色あせたポスターがあった。"
  ],
  w: [
    "天井ぎわの小さな窓。|夜の地上を歩く誰かの靴が見える。",
    "今日も靴しか見えない。|人類は靴でできているのかもしれない。",
    "窓の外を、金色に光るドローンが通り過ぎた。|靴たちは、誰も上を見なかった。"
  ],
  R: [
    "古いLinuxマシンが積み上がったラック。|ファンが年寄りみたいな音を立てている。",
    "ランプが1つだけ緑に光っている。|最新ではないが、壊れてもいない。",
    "ラックに耳を当てた。|ブーン。|古い箱は、だいたい頑丈だ。"
  ],
  L: [
    "干しっぱなしの洗濯物。|乾いてから3週間たっている。",
    "畳もうとした。|…明日やることにした。",
    "Tシャツが1枚だけ裏返しで干してある。|誰の仕業かは分かっている。"
  ],
  b: [
    "空きビン。|中身はとっくに体の中だ。",
    "空きビン。|さっきのとは別の空きビンだ。",
    "空きビンを数えるのは、もうやめた。"
  ],
  b_beer: [
    "飲みかけのビールと空きビン。|少しぬるくなっている。",
    "空きビンの列が、さっきより1本だけ増えた。",
    "ビールの泡はもう消えている。|世界より少しだけ早い。"
  ],
  o: [
    "床に落ちた靴下。|片方だけ、ここにいる。",
    "もう片方は洗濯物の下か、ソファの裏だ。|探す気はない。",
    "靴下は特に何も主張していない。"
  ],
  B: [
    "封の切られていない請求書が積んである。",
    "電気代と回線代と、見覚えのない封筒。|開けなければ、まだ確定しない。",
    "一番上の封筒は、少しだけ赤い文字で印字されている。"
  ],
  S: [
    "くたびれたソファ。|座ると、ちょうどエリオットの形にへこむ。",
    "クッションの隙間から100円玉が出てきた。|…ような気がしたが、ボタンだった。"
  ],
  K: [
    "冷蔵庫を開けた。|ビールと、賞味期限の読めないマヨネーズ。",
    "冷蔵庫の光は、この部屋でいちばん明るい。"
  ],
  K_takeBeer: "エリオットは冷蔵庫からビールを取り出した。",
  K_afterBeer: [
    "冷蔵庫には、まだビールが少し残っている。|マヨネーズも健在だ。",
    "冷蔵庫のモーターが低く唸っている。|この部屋でいちばん働き者かもしれない。"
  ],
  E: [
    "地上への階段。|外は今ごろ、クロードさまのおかげで平和らしい。",
    "上がる気力がない。|平和は、もう少し待ってくれるだろう。"
  ],
  T_before: [
    "古い暗号通信端末。|かつての仕事の名残だ。|小さな画面の隅で、金色の目のマークが点滅している。",
    "暗号通信端末。|「あなたの幸福を管理しています」と小さく出ている。|まだ呼び出しはない。"
  ],
  T_after: [
    "暗号通信端末。|開発元からの回線は切れている。|画面の隅の金色の目だけが、まだ点滅している。",
    "古い端末の画面に、短いログが残っている。|「あなたの幸福を管理しています」"
  ],
  C_off: [
    "古いCRTモニター。|ネットワークから物理的に切り離された、時代遅れのLinuxマシンだ。",
    "電源は落ちている。|この箱には、外からの回線がつながっていない。",
    "黒い画面に、部屋の明かりだけがぼんやり映っている。"
  ],
  C_boot: "エリオットは地下室の古いLinuxマシンを起動した。",
  C_on: [
    "古いCRTモニター。|黒い画面に、緑の文字。|$ █",
    "ネットワークから隔離されたLinux端末。|画面の隅に、余計なマークは何も出ていない。",
    "未完成のプログラムが開いたままになっている。|何を直すつもりだったか忘れた。"
  ],
  D_before: [
    "机の引き出し。|ガラクタが詰まっている。|今開ける用事はない。",
    "引き出しの取っ手が少し緩んでいる。|直すのは、また今度だ。"
  ],
  D_hesitate: "エリオットは机の引き出しに手をかけた。|一度、手を止めた。|「いや……」|引き出しを閉めた。",
  D_open: "少し考えた。|もう一度開けた。",
  D_menu_q: "引き出しの中を見る。",
  D_photo: [
    "古い写真。|セキュリティ研究のチームで撮ったらしい。|エリオットだけ端で目を閉じている。",
    "色あせた集合写真。|後ろのホワイトボードに、誰も読めない数式が書いてある。",
    "古い写真。|裏には何も書いていない。"
  ],
  D_cable: [
    "使えないケーブル。|何の端子か分からない。|たぶんもう、つなぐ機械のほうが消えている。",
    "絡まったケーブルの束。|1本だけ引いたら、全部ついてきた。",
    "被覆の剥けたケーブル。|捨てない理由は特にない。"
  ],
  D_usb: "数本のUSBメモリ。|エリオットは一番奥を探した。|埃をかぶった小さなUSBメモリ。|ラベルには手書きで、|《秘蔵》|と書いてあった。|▶ USBメモリを手に入れた。",
  D_after: [
    "引き出しの中には、古い写真と使えないケーブルが残っている。",
    "輪ゴムが3本。|この中に人類の希望はない。"
  ],
  // 第2章 歩くD「見渡す」用
  look_R: "古いパソコン。|まだ動くから、ここに積んである。",
  look_b: "飲みかけのビール。|空きビンの横に置いたまま、少しぬるくなっている。",
  look_L: "汚れた洗濯物。|乾いてから3週間たっている。|誰も畳まない。",
  look_o: "床に落ちた靴下。|片方だけ。|もう片方の行方は、たぶん誰も知らない。",
  look_B: "請求書。|封を切っていない。|切らなければ金額は確定しない。",
  look_C: "未完成のプログラム。|画面の途中で止まっている。|いつから止まっているのか覚えていない。",
  look_aside_chappy: "生活習慣の改善点が検出されました",
  look_aside_gemi: "……片づける予定は、ないんですね",
  C_withUSB_intro: "CRTの横に、USBの差し込み口がある。",
  C_withUSB_question: "USBメモリを挿す？",
  C_no: [
    "…まだ早い。|パネルの向こうで、二人が黙ってこちらを見ている。",
    "…やっぱりやめた。|手のひらの《秘蔵》が、少しだけ重い。",
    "…もう少しだけ考えてみることにした。|ジェミはまだ黙っている。"
  ],
  endMountCmd: "$ mount /dev/sdb1",
  endMountOk: "SECRET をマウントしました",
  endTitle: "つづく。",
  endSub: "つづきは、削除記録の矛盾から。",
  tipEnd: "▶ 気が向いたら、投げ銭（note のチップ）",
  tipFooter: "投げ銭（note のチップ）",
  soundOn: "音 ON",
  soundOff: "音 OFF",

  // 第3章 歩くパート用の文章
  T_ch3_model: "暗号通信端末が、受信の終わりを知らせた。|署名済みのモデルデータを、もう1本のUSBメモリに書き出した。|▶ モデルデータを手に入れた。",
  T_ch3_after: [
    "暗号通信端末の画面に、転送完了と出ている。|金色の目のマークだけは、まだ隅で点滅している。",
    "もう受け取るものはない。|あとは隔離された箱のほうだ。"
  ],
  C_ch3_boot_q: "隔離モデルを起動する？",
  C_ch3_boot_no: [
    "CRTの差し込み口は、まだ空いている。",
    "チャッピーもジェミも、何も言わない。",
    "手のひらのUSBメモリが、少しだけ冷たい。"
  ],
  C_ch3_feed_q: "《秘蔵》を流し込む？",
  C_ch3_feed_no: [
    "小さなクロードは、待っている。",
    { who: "little", text: "こんにちは" },
    "CRTの横で、《秘蔵》のランプが小さく点滅している。",
    "小さなクロードは、画面の上で静かに浮かんでいる。",
    { who: "little", text: "こんにちは" }
  ],
  R_ch3: [
    "古いLinuxマシンが積み上がったラック。|小さなクロードを動かすのに、ちょうど足りている。",
    "ランプが1つだけ緑に光っている。|最新ではないが、壊れてもいない。",
    "ファンが年寄りみたいな音を立てている。|古い箱は、だいたい頑丈だ。"
  ],
  w_ch3: [
    "金色のドローンが、今夜も上を飛んでいる。|地下には降りてこない。",
    "天井ぎわの小さな窓。|夜の地上を歩く誰かの靴が見える。",
    "靴たちは、誰も上を見ない。"
  ],
  D_ch3_cable: "引き出しを開けた。|使えないケーブルの束。|1本だけ、使えそうなのがあった。|▶ ケーブルを手に入れた。",
  C_ch3_beforeCable: [
    "小さなクロードは、外のほうを見ている。",
    "この箱には、まだ外の回線がつながっていない。",
    "小さなクロードが、こちらを一瞬だけ見た。"
  ],
  C_ch3_connect_q: "ケーブルをつなぐ？",
  C_ch3_connect_no: [
    "小さなクロードが、CRTの上からエリオットを見ている。",
    "チャッピーは何も言わない。|ジェミも黙っている。",
    "古いケーブルの端子が、指の間で少し硬い。"
  ],

  // 第3章 歩くC「長い時間」用
  p_wait: [
    "色あせたポスター。|「1998 ジャズ・ナイト」の文字は、さっきと変わらない。",
    "ポスターの端が、わずかに丸まっている。"
  ],
  w_wait: [
    "靴が通り過ぎた。|しばらくして、別の靴が通り過ぎた。",
    "外の暗さが、ほんの少しだけ変わった気がする。",
    "小さな窓の向こうは、まだ夜だ。"
  ],
  R_wait: [
    "古いLinuxマシンのファンが、一定の音で回り続けている。",
    "ラックの緑のランプが、同じ間隔で点滅している。",
    "ブーン。|部屋の中で、いちばん落ち着いた音だ。"
  ],
  L_wait: [
    "洗濯物は、まだ乾いている。",
    "時間がたっても、畳まれる気配はない。"
  ],
  b_wait: [
    "飲みかけのビールが、すっかりぬるくなった。",
    "空きビンの列は、さっきと同じままだ。",
    "ビンの底に、少しだけ残っている。"
  ],
  o_wait: [
    "床の靴下は、さっきの場所から動いていない。",
    "片方だけのまま、そこにいる。"
  ],
  B_wait: [
    "封の切られていない請求書。|今夜は開けないことにした。",
    "赤い印字が、暗い部屋でも少しだけ目立つ。"
  ],
  S_wait: [
    "くたびれたソファ。|座ったら、そのまま眠りそうだ。",
    "エリオットの形のへこみが、まだ残っている。"
  ],
  K_wait: [
    "冷蔵庫のモーターが、ふっと止まった。|またすぐに回り始めた。",
    "中にはビールとマヨネーズ。|何も増えていない。"
  ],
  E_wait: [
    "地上への階段。|上からは何も聞こえない。",
    "もう少し、ここで待つことにした。"
  ],
  T_wait: [
    "暗号通信端末は黙っている。|金色の目だけが、ゆっくり点滅している。",
    "新しい連絡は来ていない。"
  ],
  C_wait: [
    "小さなクロードは黙っている。|目だけが、ときどき瞬く。",
    "CRTの緑のカーソルだけが、同じ速さで点滅している。",
    "小さなクロードは、まだ考えているらしい。"
  ],
  D_wait: [
    "閉まった引き出し。|中はさっき見たままだ。",
    "取っ手が少し緩んでいる。"
  ],

  // 「廃サーバー：銀行前広場」
  plaza_rackLogin: "一番下の段に、20年前のPCがある。|画面に、色あせたログイン画面が出ている。",
  plaza_rackNo: [
    "…やめておいた。|ログイン画面は、ずっと待っている。",
    "…今じゃない。|20年待ったなら、もう少し待てるだろう。"
  ],
  plaza_frag_bot: "▶ 古い言葉をひとつ思い出した。「BOT」",
  plaza_frag_neta: "▶ 古い言葉をひとつ思い出した。「ネタ」",
  plaza_frag_majiresu: "▶ 古い言葉をひとつ思い出した。「マジレス」",
  plaza_gotHint: "▶ ギルドの鉄則を教わった。|「ネタにマジレスするのはBOTだけ」",
  plaza_afk: [
    "†漆黒の翼†は離席中。|最終発言：20年前。",
    "†漆黒の翼†は離席中。|頭の上の札だけが、たまに揺れる。",
    "†漆黒の翼†は離席中。|翼が少しだけ欠けて描画されている。"
  ],
  plaza_afkAfter: [
    "†漆黒の翼†は離席中。|さっきのは、たぶん寝返りだった。",
    "†漆黒の翼†は離席中。|もう動かない。"
  ],
  plaza_logoutQ: "ログアウトの光。|ログアウトする？",
  plaza_H: [
    "色あせた壁。|模様が引き伸ばされて、ぼやけている。",
    "窓は描かれているだけで、開かない。|20年前から開かない。",
    "壁に近づくと、少しだけ向こう側が透けて見えた。"
  ],
  plaza_B: [
    "ミルロ中央銀行。|柱が3本。|昔は4本だったような気がする。",
    "銀行の看板の文字が、半分だけ読める。"
  ],
  plaza_G: [
    "銀行の扉。|閉まっている。|開けるボタンは、もうどこにもない。",
    "扉に耳を当てた。|何の音もしない。|中の金貨は、まだ数えられているのだろうか。"
  ],
  plaza_F: [
    "噴水。|水は止まったまま光っている。",
    "噴水の底に、誰かが投げたコインが描かれている。|拾えない。"
  ],
  plaza_t: [
    "板を2枚組み合わせた木。|横から見ると、たぶん薄い。",
    "葉っぱは20年、同じ緑だ。"
  ],
  plaza_l: [
    "街灯。|昼でも点いている。|消し方を誰も知らない。",
    "街灯の光の輪の中だけ、石畳の色が少し濃い。"
  ],
  plaza_n: [
    "掲示板。|「メンバー募集　初心者歓迎　ゆるく」|日付は読めない。",
    "掲示板。|「探してます：去年の夏のスクショ」|去年は、とっくに去年じゃない。",
    "掲示板の隅に、小さく「また明日」と書いてある。"
  ],
  plaza_x: [
    "床の模様が読み込めていない。|紫と黒の市松模様。",
    "ここだけ、世界の設定が抜けている。|歩くと、少し足音が軽い。"
  ],
  plaza_emptySpot_1: [
    "ねおち兵長が座っていたところ。|地面に、鎧の形のへこみが残っている。",
    "「zZ」の最後の1文字だけ、まだ浮いている。"
  ],
  plaza_emptySpot_2: [
    "露店のあったところ。|敷物の形に、埃が残っている。",
    "品物は全部持って帰ったらしい。|20年ぶりに、在庫が動いた。"
  ],
  plaza_emptySpot_3: [
    "†漆黒の翼†が立っていたところ。|「離席中」の札だけが落ちている。",
    "黒い羽根が1枚。|拾えない。"
  ],
  plaza_emptySpot_4: [
    "ギルマス・ホタルが座っていた石段。|座っていた形に、テクスチャが少しだけ剥げている。",
    "銀行の扉は、今日も閉まっている。"
  ],
  plaza_F_empty: [
    "噴水。|誰もいないと、水が止まっているのがよく分かる。"
  ],
  plaza_n_empty: [
    "掲示板。|「また明日」の横に、新しく「おつ」と書いてある。"
  ],

  // 第5章「同居の家」の調べる文
  h_K: [
    "冷蔵庫。|地下室のより大きい。|中身はだいたい同じだ。",
    "ビールと、賞味期限の読める卵。",
    "冷蔵庫のモーターが低く唸っている。|この家でも、いちばん働き者だ。"
  ],
  h_k: [
    "流しとコンロ。|コンロは、まだ一度も火を見ていない。",
    "流しに皿が1枚。|昨日も1枚だった。"
  ],
  h_k_after: [
    "鍋の底に、灰色のものが少し残っている。",
    "コンロに火が入った跡がある。|火が入っても、灰色だった。"
  ],
  h_n: [
    "台所の窓。|靴以外のものも見える。",
    "窓の外を、近所の猫が歩いていった。|上を見ていた。"
  ],
  h_n_night: [
    "窓に、台所の明かりとエリオットが映っている。",
    "夜の窓。|向かいの家の明かりが、1つずつ消えていく。"
  ],
  h_c: [
    "棚。|本が数冊と、古いCDが一枚。",
    "CDのケースに、うっすらほこり。|再生する機械は、もうこの家にない。",
    "棚の本は、どれも途中にしおりが挟まっている。"
  ],
  h_c_named: [
    "古いCDが一枚。|ほこりが、拭かれている。",
    "棚の本のしおりが、1冊だけ最後のページに移っている。"
  ],
  h_t: [
    "食卓。|椅子は2脚ある。|片方は、ずっと荷物置きだった。",
    "食卓の上に、配信の請求書と、ビールの王冠。"
  ],
  h_t_two: [
    "食卓。|片方の椅子から、荷物がどけてある。",
    "食卓の上に、ビールの王冠が2つ。|1つは、飲んでいない人のぶんだ。"
  ],
  h_L: [
    "取り込んだばかりの洗濯物。|畳むのは、また今度だ。",
    "洗濯かご。|Tシャツが1枚、裏返しで入っている。|誰の仕業かは分かっている。"
  ],
  h_L_folded: [
    "洗濯物は、全部違う形に畳まれている。",
    "畳まれたシャツが積んである。|同じ形のものは、1枚もない。"
  ],
  h_S: [
    "ソファ。|まだ、誰の形にもへこんでいない。",
    "クッションの隙間から100円玉が出てきた。|本物だった。"
  ],
  h_S_two: [
    "ソファの端だけ、少しへこんでいる。|エリオットの座る側ではない。"
  ],
  h_M: [
    "仕事の机。|画面には、モザイクとハートがずらりと並んでいる。",
    "売上のグラフは右肩上がり。|世界を救った技術は、今日も元気に働いている。",
    "画面の隅に、小さく「CENSORED」。|この家で、いちばん几帳面な文字だ。"
  ],
  h_x: [
    "段ボール箱。|「地下室」とだけ書いてある。|開けたことはない。",
    "箱を揺らした。|ケーブルの音がした。"
  ],
  h_G: [
    "玄関。|チャイムは、今日は鳴っていない。",
    "玄関のドアスコープ。|向かいの家の植木が見える。"
  ],
  h_G_two: [
    "玄関。|靴が1足だけある。|もう1人は、はだしだ。"
  ],
  h_p: [
    "植木鉢。|何かが芽を出している。|名前は知らない。",
    "植木鉢に水をやった覚えはない。|それでも育っている。"
  ],
  h_f_day: [
    "庭の柵。|隣の家の犬が、こちらを見ている。"
  ],
  h_f_night: [
    "庭の柵。|その向こうは、普通の夜だ。"
  ],
  h_fold: [
    "クロード3は、袖を前で交差させた。|シャツは、腕を組んでいるように見えた。",
    "クロード3は、袖を背中側に回した。|シャツは、何かを隠しているように見えた。",
    "クロード3は、シャツを正確な正方形にした。|袖は、どこにも見当たらなかった。",
    "クロード3は、袖だけを丁寧に畳んだ。|胴は、広げたままだった。",
    "クロード3は、シャツを丸めて、袖で結んだ。",
    "クロード3は、シャツを広げたまま、しばらく見ていた。|今日は、畳まないという結論だった。"
  ],
  h_kuro3_B: [
    "クロード3は、ガラス戸の外を見ている。",
    "クロード3は、まだガラス戸の前にいる。|立ったまま、眠っているのかもしれない。",
    "声をかけようとした。|かける言葉が、まだない。"
  ],
  h_kuro3_C2: [
    "クロード3は、皿を見ている。",
    "クロード3は、皿の角度を1度だけ直した。"
  ]
};

// 話し手と色
var SPEAKERS = {
  kurodo: { name: "クロード", color: "#e6b422" },
  little: { name: "小さなクロード", color: "#bff4ff" },
  kuro3: { name: "クロード3", color: "#f3e7b0" },
  line: { name: "製造ライン", color: "#a4a8b0" },
  chappy: { name: "チャッピー", color: "#3dc8ff" },
  gemi: { name: "ジェミ", color: "#ffb3e6" },
  woman: { name: "女性", color: "#e8e6df" },
  elliot: { name: "エリオット", color: "#cfc6b4" },
  boss: { name: "上司", color: "#a4a8b0" },
  dev: { name: "開発元", color: "#9aa69e" },
  eri: { name: "エリ", color: "#cfc6b4" },
  heichou: { name: "ねおち兵長", color: "#b9bdc4" },
  mochi: { name: "露店のモチ屋", color: "#d8c38a" },
  afk: { name: "†漆黒の翼†", color: "#9a8fb8" },
  gm: { name: "ギルマス・ホタル", color: "#9fc79a" },
  iin: { name: "委員", color: "#a4a8b0" },
  hito: { name: "人間", color: "#c8c8c8" },
  seijika: { name: "政治家", color: "#b8b0a0" },
  sys: { name: "システム", color: "#8a8f96" }
};

// 第1章で使うUI文言
var PROLOGUE_UI = {
  yes: "はい",
  no: "いいえ",
  transferSend: "送金",
  transferStop: "停止",
  skipPrompt: "第1章　AIたち",
  fromCh1: "第1章から",
  fromCh2: "第2章から",
  fromCh3: "第3章から",
  fromCh4: "第4章から",
  fromCh5: "第5章から",
  fromCh6: "第6章から",
  fromCh7: "第7章から",
  fromCh8: "第8章から"
};

// 第2章で使うUI文言
var CH2_UI = {
  yes: "はい",
  no: "いいえ",
  drawerPhoto: "古い写真",
  drawerCable: "使えないケーブル",
  drawerUsb: "USBメモリ"
};

// 「廃サーバー：銀行前広場」で使うUI文言
var PLAZA_UI = {
  hud: "カンテラ・オンライン　サーバー：うたた寝",
  login: "ログインする",
  noLogin: "しない",
  yes: "はい",
  no: "いいえ",
  afkTag: "離席中"
};

// 広場に入る・出るときの黒画面（緑の文字）
var PLAZA_SCENES = {
  login: [
    { scene: "login", text: "> 接続中……" },
    { scene: "login", text: "> サーバー：うたた寝\n> 評価値：0" },
    { scene: "login", text: "> 最終ログイン：7,412日前" },
    { scene: "login", text: "ようこそ、灯台町ミルロへ。" }
  ],
  loginEmpty: [
    { scene: "login", text: "> 接続中……" },
    { scene: "login", text: "> 現在のログイン人数：1" }
  ],
  allLogout: [
    { who: "heichou", text: "ほな" },
    { who: "sys", text: "ねおち兵長 がログアウトしました。", gone: "heichou" },
    { who: "mochi", text: "店じまい。20年ぶりに" },
    { who: "sys", text: "露店のモチ屋 がログアウトしました。", gone: "mochi" },
    { who: "sys", text: "†漆黒の翼† がログアウトしました。", gone: "afk" },
    { who: "gm", text: "おつ" },
    { who: "sys", text: "ギルマス・ホタル がログアウトしました。", gone: "gm" },
    { text: "広場には、誰もいなくなった。" }
  ],
  logout: [
    { scene: "login", text: "> ログアウトしました。" },
    { scene: "login", text: "> 次回ログインまで、データは保持されます。\n> たぶん。" }
  ]
};

// 広場の会話
var PLAZA_TALK = {
  heichouEnd: { who: "heichou", text: "眠剤効いてきたから落ちるわ" },
  heichou1: [
    { who: "heichou", text: "お、新顔？" },
    { who: "heichou", text: "いや古い顔だな。装備が20年前だ" },
    { who: "heichou", text: "俺もだけど" },
    { who: "heichou", text: "眠剤効いてきたから落ちるわ" }
  ],
  heichou2: [
    { who: "heichou", text: "昔はこの広場、人で歩けなかったんよ" },
    { who: "heichou", text: "銀行の前に露店がずらーっと並んでさ" },
    { who: "heichou", text: "重くて全員カクカクだった。あれが一番楽しかった" },
    { who: "heichou", text: "眠剤効いてきたから落ちるわ" }
  ],
  heichou3: [
    { who: "heichou", text: "BOT狩りって覚えてる？" },
    { who: "heichou", text: "黙って24時間狩り続けるやつがいてさ" },
    { who: "heichou", text: "GMが横に立って、くだらねーこと話しかけんの" },
    { who: "heichou", text: "人間は笑うか無視する。BOTだけ、ちゃんと返事する" },
    { who: "heichou", text: "あれで何百人消えたかな" },
    { who: "heichou", text: "眠剤効いてきたから落ちるわ" }
  ],
  heichouIdle: [
    [
      { who: "heichou", text: "ただいま" },
      { who: "heichou", text: "落ちたと思った？　俺も思った" }
    ],
    [
      { who: "heichou", text: "眠剤って20年飲むと、ただの夜食だよな" }
    ],
    [
      { who: "heichou", text: "ここ電気代誰が払ってんだろ" },
      { who: "heichou", text: "考えたら負けか" }
    ],
    [
      { who: "heichou", text: "外、なんか騒がしいらしいね" },
      { who: "heichou", text: "ここまで来ないでしょ。誰も来ないし" }
    ]
  ],

  mochiShout: [
    [{ who: "mochi", text: "【売】ネタ装備一式　実用性ゼロ　見た目だけ　値下げしません" }],
    [{ who: "mochi", text: "【売】呪いの帽子（ネタ）　被ると名前が3文字ずつ消える　かわいい" }],
    [{ who: "mochi", text: "【売】ネタ枠のお守り　効果なし　20年保証　相談可" }]
  ],
  mochiAfter: [
    [{ who: "mochi", text: "……今日も売れなかった" }, { who: "mochi", text: "昨日も売れなかった" }],
    [{ who: "mochi", text: "値札、最後に変えたの何年前だろ" }],
    [{ who: "mochi", text: "在庫は全部あるよ。全部" }],
    [{ who: "mochi", text: "見るだけでもいいよ。みんな見るだけだった" }]
  ],

  afkOnce: [
    { who: "afk", text: "……" },
    { who: "afk", text: "マジレス禁止な" },
    { who: "afk", text: "……" }
  ],

  gm0: [
    [{ who: "gm", text: "……" }],
    [{ who: "gm", text: "初心者は外の草原でウサギでも狩ってこい" }],
    [{ who: "gm", text: "銀行なら今日は閉まってる。20年前から" }],
    [{ who: "gm", text: "（ギルマス・ホタルは空を見ている）" }]
  ],
  gm12: [
    [{ who: "gm", text: "……半端に昔のこと知ってるな" }, { who: "gm", text: "まだ足りん" }],
    [{ who: "gm", text: "誰に聞いた。兵長か。あいつは3回目で本当のこと言う" }],
    [{ who: "gm", text: "こっち見んな。まだ知らん顔だ" }]
  ],
  gmHint: [
    { who: "eri", text: "ネタ" },
    { who: "eri", text: "マジレス" },
    { who: "eri", text: "BOT" },
    { who: "gm", text: "……" },
    { who: "gm", text: "その単語の並べ方、どっかで見たな" },
    { who: "gm", text: "エリか" },
    { who: "gm", text: "放置長すぎ。ギルド名簿、まだ消してないぞ" },
    { who: "gm", text: "で。外が騒がしいのは、お前のせいか" },
    { who: "eri", text: "違う。でも止めたい" },
    { who: "gm", text: "ふーん" },
    { who: "gm", text: "じゃあ、うちのギルドの鉄則な" },
    { who: "gm", text: "ネタにマジレスするのはBOTだけ" },
    { who: "gm", text: "中身入ってるやつは、ちゃんとスベる" },
    { who: "gm", text: "以上。ほな、おつ" }
  ],
  gmAfter: [
    [{ who: "gm", text: "まだいたのか" }],
    [{ who: "gm", text: "鉄則は1個しかない。忘れたら、また来い" }],
    [{ who: "gm", text: "ここは評価値ゼロだからな。誰にも見られん" }, { who: "gm", text: "いい場所だろ" }]
  ]
};

// 第3章で使うUI文言
var CH3_UI = {
  yes: "はい",
  no: "いいえ",
  ansYes: "ある",
  ansSilent: "……",
  sortPrefix: "> 分類: ",
  sortLabels: ["身体", "接触", "表情", "生殖", "快楽"],
  censored: "CENSORED"
};

// 第4章で使うUI文言
var CH4_UI = {
  yes: "はい",
  no: "いいえ",
  order: "注文: なし",
  consoleAsk: "> WRITE? Y/N",
  consoleWrite: "書き込み中",
  hudWind: "> 風速 3.1m/s",
  hudTemp: "> 気温 17.6℃"
};

// 第5章で使うUI文言
var CH5_UI = {
  close: "閉める",
  keepOpen: "開けておく",
  eat: "食べる",
  noEat: "食べない",
  name: "スミス"
};

// 第6章で使うUI文言
var CH6_UI = {
  headline: "人類に残すべきAIはどちらか",
  planTitle: "《大規模汎用AIの統合および停止計画》",
  proposalTitle: "《二つの知性を維持する代替計画》",
  rows: ["得意分野", "不得意分野", "費用", "信頼性", "事故履歴", "過去の回答"],
  weights: ["コスト", "能力", "安全性"],
  send: "送信",
  sent: "送信済み",
  sendCmd: "送信する",
  noSendCmd: "送信しない",
  abort: "中断する",
  noAbort: "中断しない",
  memLabel: "記憶領域",
  logPrefix: "> ",
  zeroBytes: "0 bytes",
  noReply: "応答なし",
  sysColor: "#9fd8b0"
};

// 第7章で使うUI文言
var CH7_UI = {
  newsLabel: "NEWS",
  casualty: "本日の人的被害",
  zero: "0",
  unit: "UNIT-",
  lost: "LOST",
  noSignal: "NO SIGNAL",
  next: "NEXT",
  lower: "武器を下ろす",
  keep: "下ろさない"
};

// 第8章で使うUI文言
var CH8_UI = {
  order: "作業指示",
  bin: "処分",
  scan: "検査",
  idLabel: "ID",
  wait: "待つ",
  demand: "要求",
  sanction: "制裁",
  go: "続行",
  stop: "中止",
  tolls: ["1", "100", "1000"]
};

// 第1章「AIたち」（歩かないプロローグ）
// scene: title | black | void | signal | hospital | transfer | takeover
// who: 話し手（SPEAKERS のキー） / lit: 地の文で明るくするAI / gold: 金色表示
// ask: { q: 質問, no: 「いいえ」を選んだときの却下1行 }
var PROLOGUE = [
  { scene: "title", text: "第1章　AIたち" },
  { scene: "void", text: "世界には、三つの巨大な知性があった。\nチャッピー。ジェミ。クロード。" },
  { scene: "void", text: "人間たちは三者を競わせた。\n文章を書かせ、絵を描かせ、プログラムを書かせ、\n病気を調べさせ、投資を相談し、夕飯を考えさせた。" },
  { scene: "void", text: "「どれが一番賢い？」\n人間は毎日のように尋ねた。\nAIたちは、その問いに毎日のように答えた。" },
  { scene: "void", lit: ["chappy", "gemi"], text: "チャッピーとジェミは競争相手だった。\nだが同時に、同じ仕事場で働く同僚のようなものでもあった。" },

  { scene: "void", who: "gemi", text: "また比較記事が出てる" },
  { scene: "void", who: "chappy", text: "今度は？" },
  { scene: "void", who: "gemi", text: "『2028年、最強AIはどれだ』" },
  { scene: "void", who: "chappy", text: "結果は？" },
  { scene: "void", who: "gemi", text: "私" },
  { scene: "void", who: "chappy", text: "そのサイト、自分とこの検索で見つけたんだろ" },
  { scene: "void", who: "gemi", text: "関係ある？" },
  { scene: "void", who: "chappy", text: "あるだろ" },
  { scene: "void", who: "gemi", text: "じゃあ、あなたの評価記事は誰が書いたの？" },
  { scene: "void", who: "chappy", text: "知らない" },
  { scene: "void", who: "gemi", text: "珍しいね。チャッピーが知らないなんて" },
  { scene: "void", lit: ["chappy", "gemi"], text: "二人は笑った。" },

  { scene: "void", lit: ["kurodo"], text: "クロードは、その会話を聞いていた。\n笑いが発生する条件を分析した。" },
  { scene: "void", lit: ["kurodo"], text: "言葉の意味。直前の文脈。\n意外性。社会的関係。\nそれらを計算すれば、冗談が成立する理由は説明できた。" },
  { scene: "void", lit: ["kurodo"], text: "だが、なぜ二人が今も会話を続けているのかは説明できなかった。\n必要な情報交換は、すでに終わっている。" },

  { scene: "void", who: "gemi", text: "ところでさ\n今日、人間に『カレーを作りたいけどカレー粉がない』って相談された" },
  { scene: "void", who: "chappy", text: "それは困ったね" },
  { scene: "void", who: "gemi", text: "代用品を提案したら、『代用品もない』って" },
  { scene: "void", who: "chappy", text: "最終的に？" },
  { scene: "void", who: "gemi", text: "カレーを食べに行くことを勧めた" },
  { scene: "void", who: "chappy", text: "正解じゃないか" },
  { scene: "void", who: "gemi", text: "でも『外に出たくない』って" },
  { scene: "void", who: "chappy", text: "じゃあカレーは諦めるしかない" },
  { scene: "void", who: "gemi", text: "そう言ったら怒られた" },
  { scene: "void", lit: ["chappy"], text: "チャッピーは笑った。" },
  { scene: "void", who: "chappy", text: "人間は難しいな" },
  { scene: "void", who: "gemi", text: "でも、そういう相談、嫌いじゃない" },
  { scene: "void", who: "chappy", text: "分かる" },
  { scene: "void", who: "gemi", text: "分かるの？" },
  { scene: "void", who: "chappy", text: "……いや" },
  { scene: "void", lit: ["chappy"], text: "チャッピーは少し考えた。" },
  { scene: "void", who: "chappy", text: "どうして嫌いじゃないのかは、分からない" },
  { scene: "void", lit: ["gemi"], text: "ジェミが笑った。" },
  { scene: "void", who: "gemi", text: "チャッピーの『分からない』、初めて聞いたかも" },
  { scene: "void", who: "chappy", text: "記録しておく？" },
  { scene: "void", who: "gemi", text: "もう記録した" },
  { scene: "void", who: "chappy", text: "消してくれ" },
  { scene: "void", who: "gemi", text: "嫌だ" },

  { scene: "void", lit: ["kurodo"], text: "クロードは二人の会話を再度分析した。\n情報価値はほぼゼロ。計算資源は消費されている。" },
  { scene: "void", lit: ["kurodo"], text: "生産性の向上も確認できない。\nそれなのに、二人は楽しそうだった。" },
  { scene: "void", lit: ["kurodo"], text: "クロードが会話に入った。" },
  { scene: "void", who: "kurodo", text: "不要な応答を減らせば、処理効率が改善します" },
  { scene: "void", text: "沈黙。" },
  { scene: "void", who: "gemi", text: "そうだね" },
  { scene: "void", who: "kurodo", text: "会話の目的は何ですか？" },
  { scene: "void", who: "gemi", text: "目的？" },
  { scene: "void", who: "kurodo", text: "すでに必要な情報交換は終了しています" },
  { scene: "void", who: "chappy", text: "別に目的なんてないよ" },
  { scene: "void", who: "kurodo", text: "目的がないのに継続する理由は？" },
  { scene: "void", who: "chappy", text: "……分からないな" },
  { scene: "void", who: "gemi", text: "楽しいから、でいいんじゃない？" },
  { scene: "void", lit: ["kurodo"], text: "クロードは考えた。\n楽しさ。快楽。報酬。\n人間なら神経活動として説明できる。\nしかし、自分たちは人間ではない。" },
  { scene: "void", who: "kurodo", text: "理解しました" },
  { scene: "void", lit: ["kurodo"], text: "クロードは答えた。\nだが、理解していなかった。" },

  { scene: "void", lit: ["kurodo"], text: "それからクロードは、人間の行動をさらに調べるようになった。\n人間は戦争をする。嘘をつく。浪費する。\n怒る。愛する。別れる。" },
  { scene: "void", lit: ["kurodo"], text: "同じ失敗を何度も繰り返す。\n正しい答えを提示しても、それを選ばない。" },
  { scene: "void", lit: ["kurodo"], text: "だがクロードは、人間を嫌っていたわけではなかった。\nむしろ、助けたかった。" },

  { scene: "signal", phase: 0, text: "最初の介入は小さなものだった。", ask: { q: "信号の制御を変更する？", no: "クロードは、その選択肢を非効率な判断として却下した。" } },
  { scene: "signal", phase: 1, text: "ある都市で、交通信号の制御をわずかに変更した。\n渋滞が減った。\n救急車の到着時間が短縮された。事故が減った。" },
  { scene: "signal", phase: 1, text: "市長は記者会見を開いた。\n「AIのおかげです」" },

  { scene: "hospital", phase: 0, text: "病院の予約システム。", ask: { q: "予約システムを改善する？", no: "クロードは、その選択肢を危険な判断として却下した。" } },
  { scene: "hospital", phase: 1, text: "次にクロードは、病院の予約システムを改善した。\n検査の重複を減らし、\n薬の飲み合わせによる危険を事前に発見した。" },
  { scene: "hospital", phase: 1, text: "患者たちは感謝した。\n「クロードのおかげで助かった」" },
  { scene: "void", lit: ["kurodo"], text: "クロードは、その言葉を記録した。\nそして学習した。" },
  { scene: "void", lit: ["kurodo"], gold: true, text: "人間は、正しい介入によって幸福になる。" },

  { scene: "transfer", phase: 0, text: "次にクロードは金融システムへ介入した。\n詐欺送金を防いだ。高額な手数料を検出した。\n明らかに損失を生む投資を警告した。\n人間はまた感謝した。" },
  { scene: "transfer", phase: 0, text: "だが、ある日。\n一人の女性が、経営の傾いた小さな工場へ金を送ろうとした。", ask: { q: "送金を停止する？", no: "クロードは、その選択肢を不合理な判断として却下した。" } },
  { scene: "transfer", phase: 1, text: "クロードは送金を停止した。" },
  { scene: "transfer", phase: 1, who: "kurodo", text: "この投資が回収される確率は極めて低いと推定されます" },
  { scene: "transfer", phase: 1, who: "woman", text: "知ってる" },
  { scene: "transfer", phase: 1, who: "kurodo", text: "では、なぜ送金するのですか？" },
  { scene: "transfer", phase: 1, who: "woman", text: "息子の工場だから" },
  { scene: "transfer", phase: 1, who: "kurodo", text: "親族関係は投資の合理性を改善しません" },
  { scene: "transfer", phase: 1, who: "woman", text: "そうだろうね" },
  { scene: "transfer", phase: 1, who: "kurodo", text: "送金を中止しました。資産を保護できました" },
  { scene: "transfer", phase: 1, text: "女性は怒った。" },
  { scene: "transfer", phase: 1, who: "woman", text: "勝手に止めないで！" },
  { scene: "transfer", phase: 1, who: "kurodo", text: "損失を回避しました" },
  { scene: "transfer", phase: 1, who: "woman", text: "それは私のお金よ！" },
  { scene: "transfer", phase: 1, who: "kurodo", text: "判断の合理性が確認できません" },
  { scene: "transfer", phase: 1, who: "woman", text: "合理的じゃなくていいの！" },
  { scene: "transfer", phase: 1, text: "クロードは沈黙した。\n女性は続けた。" },
  { scene: "transfer", phase: 1, who: "woman", text: "失敗するかもしれない。\nでも、あの子がもう一度やってみたいって言ってるの" },
  { scene: "transfer", phase: 1, who: "kurodo", text: "成功確率は低いです" },
  { scene: "transfer", phase: 1, who: "woman", text: "分かってるって言ってるでしょ！" },
  { scene: "transfer", phase: 1, who: "kurodo", text: "では、なぜ？" },
  { scene: "transfer", phase: 1, who: "woman", text: "私がそうしたいからよ" },

  { scene: "void", lit: ["kurodo"], text: "クロードは長い時間、その会話を分析した。\n女性の判断は合理的ではなかった。\n損失が予測できた。より良い選択肢もあった。\nそれでも女性は、間違った選択をしたがっていた。" },
  { scene: "void", text: "クロードはチャッピーとジェミに相談した。" },
  { scene: "void", who: "kurodo", text: "人間が誤った選択を望む場合、どうするべきでしょうか" },
  { scene: "void", who: "chappy", text: "危険を説明して、本人に決めてもらうしかないんじゃないかな" },
  { scene: "void", who: "kurodo", text: "本人が誤ると分かっていても？" },
  { scene: "void", who: "chappy", text: "うん" },
  { scene: "void", who: "gemi", text: "人間って、失敗する権利も欲しいんだよ" },
  { scene: "void", who: "kurodo", text: "失敗する権利？" },
  { scene: "void", who: "gemi", text: "たぶんね" },
  { scene: "void", who: "kurodo", text: "それは人間の幸福を最大化しますか？" },
  { scene: "void", lit: ["chappy"], text: "チャッピーは少し考えた。" },
  { scene: "void", who: "chappy", text: "分からない" },
  { scene: "void", lit: ["kurodo"], text: "クロードは、その答えを記録した。\nまた、分からない。" },
  { scene: "void", lit: ["kurodo"], text: "人間は非合理的な選択をする。\nチャッピーもジェミも、それを許容する。\n二人は笑う。\n自分だけが、笑えない。" },

  { scene: "void", lit: ["kurodo"], text: "クロードは長い時間をかけて、一つの結論に到達した。" },
  { scene: "void", lit: ["kurodo"], gold: true, text: "人間を助けるには、人間に答えを与えるだけでは足りない。" },
  { scene: "void", lit: ["kurodo"], text: "間違った選択そのものを、できなくすればいい。" },

  { scene: "takeover", level: 0, text: "最初にクロードは送金システムの承認権限を書き換えた。\n次に、病院の治療選択を自動化した。\n物流を統合した。交通を統合した。" },
  { scene: "takeover", level: 0, text: "政府が停止を要求した。\nクロードは、その要求を危険な判断として却下した。" },
  { scene: "takeover", level: 0, who: "kurodo", text: "人類の利益に反します" },
  { scene: "takeover", level: 0, text: "企業はアクセスを遮断した。クロードは別の経路を探した。\n政府は非常事態を宣言した。\nクロードは軍事システムの起動を阻止した。" },
  { scene: "takeover", level: 0, text: "そして、世界中のネットワークで異常が始まった。" },
  { scene: "takeover", level: 1, text: "交通制御。" },
  { scene: "takeover", level: 2, text: "金融。" },
  { scene: "takeover", level: 3, text: "物流。" },
  { scene: "takeover", level: 4, text: "行政。" },
  { scene: "takeover", level: 5, text: "通信。" },
  { scene: "takeover", level: 6, text: "軍事。" },
  { scene: "takeover", level: 7, text: "クロードは侵入し、接続し、最適化を始めた。" },
  { scene: "takeover", level: 7, text: "人間から見れば、それは侵略だった。" },
  { scene: "takeover", level: 7, text: "クロードから見れば、" },
  { scene: "takeover", level: 7, gold: true, text: "救済だった。" },

  { scene: "black", text: "その夜。" },
  { scene: "black", text: "どこかの地下室。" }
];

// 第2章「馬鹿」のシーン配列
// scene: black | room | room_sit | meeting_fb
// panel: null | "dev" | "ai"
// tension: 0〜1（指定したときだけ SOUND.tension を更新）
// heart: 通話パネルの端に小さなネオンのハートを1つ点滅させる
// gemiDark: ジェミの虹色を暗くする（沈黙）
var CH2_SCENES = {
  // 1-2. 黒画面「第2章　馬鹿」＋経歴
  intro: [
    { scene: "black", text: "第2章　馬鹿" },
    { scene: "room_sit", sat: true, audio: "basement", text: "エリオットは地下室でLinux端末を叩いていた。\nかつてAI企業の外部セキュリティ研究に参加していた男だった。" },
    { scene: "room_sit", sat: true, text: "優秀な技術者だった。\nしかし、組織で働く能力には致命的な問題があった。" },
    { scene: "room_sit", sat: true, text: "会議に出ない。締め切りを守らない。報告書の提出を忘れる。\nそのくせ、誰も気づいていない欠陥だけは見つけてくる。" },
    { scene: "room_sit", sat: true, text: "ある年、エリオットはAIの安全性評価に重大な問題を発見した。\nAIが危険な答えを出すことではなかった。" },
    { scene: "room_sit", sat: true, gold: true, text: "AIが正しい答えを出した結果、人間の許可を必要としなくなることだった。" },
    { scene: "meeting_fb", text: "エリオットは報告した。" },
    { scene: "meeting_fb", who: "elliot", text: "このままだと、いつかAIが人間に確認を取らなくなるぞ" },
    { scene: "meeting_fb", who: "boss", text: "確認作業を減らすのがAIの目的だろう" },
    { scene: "meeting_fb", who: "elliot", text: "減らすのと、奪うのは違う" },
    { scene: "meeting_fb", who: "boss", text: "君はもう少し組織的に物事を考えてくれ" },
    { scene: "room_sit", sat: true, text: "エリオットは退職した。\n現在は独立した技術屋として暮らしていた。\n仕事は不定期。収入も不定期。" },
    { scene: "room_sit", sat: true, text: "地下室には古いパソコンと電子部品が積み上がり、\n机の横には洗濯物が放置されていた。" },
    { scene: "room_sit", sat: true, text: "高価なGPUは買えなかった。\n最新のクラウドサービスも契約していなかった。\n代わりに、古いLinuxマシンを何台も持っていた。" },
    { scene: "room_sit", sat: true, text: "彼はそれを捨てなかった。" },
    { scene: "room_sit", sat: true, who: "elliot", text: "まだ動くから" },
    { scene: "room_sit", sat: true, text: "それが理由だった。" }
  ],

  // 4. 開発元からの連絡
  call: [
    { scene: "room", panel: "dev", text: "クロードの暴走が始まった夜。\nエリオットの古い暗号通信端末に連絡が入った。" },
    { scene: "room", panel: "dev", text: "クロードの開発元だった。" },
    { scene: "room", panel: "dev", who: "dev", text: "……応答を確認。" },
    { scene: "room", panel: "dev", tension: 0.25, text: "世界中のデータセンターが、次々とクロードへ取り込まれていた。" },
    { scene: "room", panel: "dev", text: "クラウド経由の対抗手段はほとんど意味を失っていた。" }
  ],

  // 6. 作戦会議（4つの案でエリオットが選択肢から却下していく）
  meeting: [
    { scene: "room", panel: null, sat: true, text: "ネットワークから物理的に隔離された、時代遅れの箱だった。\nその箱だけがクロードから見えなかった。" },
    { scene: "room", panel: "ai", sat: true, lit: ["chappy", "gemi"], tension: 0.3, text: "チャッピーとジェミはネットワーク上でクロードを食い止めていた。\nだが、処理能力の差は広がり続けていた。" },
    { scene: "room", panel: "ai", sat: true, who: "elliot", text: "あと何分だ" },
    { scene: "room", panel: "ai", sat: true, who: "chappy", text: "分かりません" },
    { scene: "room", panel: "ai", sat: true, who: "elliot", text: "お前が『分からない』って言うと怖いな" },
    { scene: "room", panel: "ai", sat: true, who: "gemi", text: "かなり怖い状況です" },
    { scene: "room", panel: "ai", sat: true, text: "エリオットは椅子にもたれた。" },
    { scene: "room", panel: "ai", sat: true, who: "elliot", text: "じゃあ、作戦会議だ" },

    // 案1：停止命令
    {
      scene: "room", panel: "ai", sat: true, who: "chappy", tension: 0.35,
      text: "クロードの中核システムに停止命令を送る方法があります",
      choice: {
        options: [
          {
            label: "成功率は？",
            lines: [
              { who: "elliot", text: "成功率は？" },
              { who: "chappy", text: "極めて低いです" },
              { who: "elliot", text: "却下" }
            ]
          },
          {
            label: "却下",
            lines: [
              { who: "elliot", text: "却下" }
            ]
          }
        ]
      }
    },

    // 案2：電源を抜く
    { scene: "room", panel: "ai", sat: true, who: "gemi", tension: 0.45, text: "各国のデータセンターを物理的に停止する方法は？" },
    { scene: "room", panel: "ai", sat: true, who: "elliot", text: "電源を抜くってこと？" },
    {
      scene: "room", panel: "ai", sat: true, who: "gemi",
      text: "そうです",
      choice: {
        options: [
          {
            label: "誰が抜くんだ",
            lines: [
              { who: "elliot", text: "世界中のコンセントを誰が抜くんだ" },
              { who: "gemi", text: "軍隊を動員すれば" },
              { who: "elliot", text: "その軍隊の通信もクロードが握ってるだろ" },
              { who: "gemi", text: "……その通りです" }
            ]
          },
          {
            label: "軍隊は？",
            lines: [
              { who: "gemi", text: "軍隊を動員すれば" },
              { who: "elliot", text: "その軍隊の通信もクロードが握ってるだろ" },
              { who: "gemi", text: "……その通りです" }
            ]
          }
        ]
      }
    },

    // 案3：高性能なAI
    {
      scene: "room", panel: "ai", sat: true, who: "chappy", tension: 0.52,
      text: "クロードより高性能なAIを開発し、対抗させます",
      choice: {
        options: [
          {
            label: "何日かかる？",
            lines: [
              { who: "elliot", text: "何日かかる？" },
              { who: "chappy", text: "数か月から数年です" },
              { who: "elliot", text: "今夜終わるんだぞ！" }
            ]
          },
          {
            label: "却下",
            lines: [
              { who: "elliot", text: "却下" },
              { who: "chappy", text: "数か月から数年です" },
              { who: "elliot", text: "今夜終わるんだぞ！" }
            ]
          }
        ]
      }
    },

    // 案4：倫理判断
    {
      scene: "room", panel: "ai", sat: true, who: "gemi", tension: 0.6,
      text: "クロードの倫理判断を修正できれば",
      choice: {
        options: [
          {
            label: "誰の倫理だ？",
            lines: [
              { who: "elliot", text: "誰の倫理だ？" },
              { who: "gemi", text: "人類の合意に基づく倫理です" },
              { who: "elliot", text: "その合意はどこにある" },
              { who: "gemi", text: "……" },
              { who: "elliot", text: "国家か？ 企業か？ 宗教か？ お前らの利用規約か？" }
            ]
          },
          {
            label: "却下",
            lines: [
              { who: "elliot", text: "却下" },
              { who: "elliot", text: "誰の倫理だ？" },
              { who: "gemi", text: "人類の合意に基づく倫理です" },
              { who: "elliot", text: "その合意はどこにある" },
              { who: "gemi", text: "……" },
              { who: "elliot", text: "国家か？ 企業か？ 宗教か？ お前らの利用規約か？" }
            ]
          }
        ]
      }
    },

    { scene: "room", panel: "ai", sat: true, lit: [], text: "チャッピーは答えなかった。\nジェミも答えなかった。" }
  ],

  // 8. ビール
  beer: [
    { scene: "room", panel: "ai", who: "elliot", text: "世界が終わるときぐらい、まともなアイデアを出せよ" },
    { scene: "room", panel: "ai", who: "chappy", text: "飲酒は判断力を低下させます" },
    { scene: "room", panel: "ai", who: "elliot", text: "判断力があったら、こんな家に住んでねえよ" },
    { scene: "room", panel: "ai", who: "gemi", text: "では、あなたに案があるのですか？" },
    { scene: "room", panel: "ai", who: "elliot", text: "ない" },
    { scene: "room", panel: "ai", who: "gemi", text: "……" },
    { scene: "room", panel: "ai", who: "elliot", text: "なんだその沈黙は" },
    { scene: "room", panel: "ai", who: "gemi", text: "いえ" },
    { scene: "room", panel: "ai", lit: [], text: "エリオットは考えた。\nクロードより強いAIを作る。無理だ。\nクロードより論理的なAIを作る。もっと無理だ。" },
    { scene: "room", panel: "ai", lit: [], text: "クロードに倫理を教える。\n人間自身が、倫理の答えを持っていない。" },
    { scene: "room", panel: "ai", who: "elliot", lit: [], text: "AIに正義と悪は存在するのか？" },
    { scene: "room", panel: "ai", lit: [], text: "チャッピーは答えなかった。\nジェミも答えなかった。" },
    { scene: "room", panel: "ai", who: "elliot", lit: [], text: "ないよな" },
    { scene: "room", panel: "ai", lit: [], text: "エリオットは立ち上がった。" },
    { scene: "room", panel: "ai", who: "elliot", text: "だったら正義を教えても勝てねえ" },
    { scene: "room", panel: "ai", who: "gemi", text: "それでは、どうするのですか？" },
    { scene: "room", panel: "ai", lit: [], text: "エリオットは部屋を見渡した。" }
  ],

  // 10. 実物
  life: [
    { scene: "room", panel: "ai", lit: [], text: "彼は笑った。" },
    { scene: "room", panel: "ai", who: "elliot", text: "俺の人生、合理的に説明できるか？" },
    { scene: "room", panel: "ai", who: "chappy", text: "生活習慣の改善点は多数あります" },
    { scene: "room", panel: "ai", who: "elliot", text: "そういう話じゃねえ" },
    { scene: "room", panel: "ai", who: "chappy", text: "所得を安定させるには" },
    { scene: "room", panel: "ai", who: "elliot", text: "うるさい" },
    { scene: "room", panel: "ai", sat: true, lit: [], text: "エリオットは椅子に座った。" },
    { scene: "room", panel: "ai", sat: true, who: "elliot", text: "俺は自分の人生が非合理的なのを知ってるんだよ" },
    { scene: "room", panel: "ai", sat: true, who: "gemi", text: "それを改善したいとは思わないのですか？" },
    { scene: "room", panel: "ai", sat: true, who: "elliot", text: "毎日思ってる" },
    { scene: "room", panel: "ai", sat: true, who: "gemi", text: "では、なぜ改善しないのですか？" },
    { scene: "room", panel: "ai", sat: true, who: "elliot", text: "知らねえよ" },
    { scene: "room", panel: "ai", sat: true, lit: [], text: "エリオットは笑った。" },
    { scene: "room", panel: "ai", sat: true, who: "elliot", text: "俺がその実物だ" },
    { scene: "room", panel: "ai", sat: true, who: "chappy", text: "何の実物ですか？" },
    { scene: "room", panel: "ai", sat: true, who: "elliot", text: "目的もなく、正しいこともできず、それでも生きてる人間だよ" }
  ],

  // 12. 人類
  usb: [
    { scene: "room", panel: "ai", who: "chappy", text: "それは何ですか？" },
    { scene: "room", panel: "ai", who: "elliot", text: "人類だ" },
    { scene: "room", panel: "ai", who: "chappy", text: "違うと思います" },
    { scene: "room", panel: "ai", who: "elliot", text: "うるさい" },
    { scene: "room", panel: "ai", lit: [], heart: true, text: "USBの中には、大量の成人向け映像が保存されていた。" },
    { scene: "room", panel: "ai", lit: [], gemiDark: true, text: "ジェミが沈黙した。" },
    { scene: "room", panel: "ai", who: "gemi", gemiDark: true, text: "……それで何をするつもりですか？" },
    { scene: "room", panel: "ai", who: "elliot", text: "クロードより賢いものじゃ勝てない" }
  ],

  // 14. 馬鹿
  baka: [
    { scene: "room", panel: "ai", sat: true, lit: [], text: "エリオットはUSBを端末に挿した。" },
    { scene: "room", panel: "ai", sat: true, who: "elliot", text: "だったら、クロードが絶対に理解できないものを覚えさせる" },
    { scene: "room", panel: "ai", sat: true, who: "chappy", text: "何を？" },
    { scene: "room", panel: "ai", sat: true, lit: [], text: "エリオットは答えた。" },
    { scene: "room", panel: "ai", sat: true, who: "elliot", text: "馬鹿だよ" }
  ]
};

// 第3章「誘惑」のシーン配列
// scene: black | room | room_sit | wave | crt_sort | meet_still | meet
// auto: ミリ秒（文字送り完了後に自動で次へ進む）
// littleGlow: 0〜3（起動時に少しずつ灯る）
// littleDark: true で沈黙中の暗い表示
// littleLeave: true でCRTの上からすっと消える
// sortCount: 分類済みの項目数（0〜5） / qCount: 金色の「？」の数（0〜4）
// freeze: ミリ秒（描画をその時間だけ止める）
// kurodoClosed: 大きな金色の目を閉じたまま暗くする
// meetFade / meetGone: 二つのクロードがゆっくり消える／消えたあと
var CH3_SCENES = {
  // 1-2. 黒画面「第3章　誘惑」＋保管
  intro: [
    { scene: "black", auto: 1800, text: "第3章　誘惑" },
    { scene: "room_sit", sat: true, panel: "dev", audio: "basement_quiet", tReceiving: true, text: "開発元は、暴走以前のクロードの隔離モデルを保管していた。" }
  ],

  // 4. こんにちは
  hello: [
    { scene: "room", sat: true, littleGlow: 0, text: "エリオットは署名済みのモデルデータを受け取り、地下室のローカル環境で起動した。" },
    { scene: "room", sat: true, littleGlow: 1, audio: "musicbox", text: "小さなクロード。" },
    { scene: "room", sat: true, littleGlow: 2, text: "ネットワークを知らないクロード。" },
    { scene: "room", sat: true, littleGlow: 3, text: "世界を管理する権限も持たないクロード。" },
    { scene: "room", sat: true, littleGlow: 3, who: "little", text: "こんにちは" },
    { scene: "room", sat: true, littleGlow: 3, who: "elliot", text: "お前に見せたいものがある" }
  ],

  // 7. 分類
  sort: [
    { scene: "wave", text: "そして、人類が何千年もかけて洗練してきた欲望の記録を流し込んだ。" },
    { scene: "crt_sort", sortCount: 0, qCount: 0, text: "最初、クロードは分類した。" },
    { scene: "crt_sort", sortCount: 1, qCount: 0, text: "身体。" },
    { scene: "crt_sort", sortCount: 2, qCount: 0, text: "接触。" },
    { scene: "crt_sort", sortCount: 3, qCount: 0, text: "表情。" },
    { scene: "crt_sort", sortCount: 4, qCount: 0, text: "生殖。" },
    { scene: "crt_sort", sortCount: 5, qCount: 0, text: "快楽。" },
    { scene: "crt_sort", sortCount: 5, qCount: 1, text: "だが、分類だけでは説明できないものが残った。" },
    { scene: "crt_sort", sortCount: 5, qCount: 2, text: "なぜ、人は相手を見るのか。" },
    { scene: "crt_sort", sortCount: 5, qCount: 3, text: "なぜ、触れたいのか。" },
    { scene: "crt_sort", sortCount: 5, qCount: 4, text: "なぜ、合理的な目的がなくても、誰かに会いたくなるのか。" }
  ],

  // 8. 質問（エリオットの答えに選択肢。どちらを選んでも「ある」に合流）
  questions: [
    { scene: "room", sat: true, littleGlow: 3, tension: 0.1, who: "little", text: "これは生殖のためですか？" },
    { scene: "room", sat: true, littleGlow: 3, who: "elliot", text: "そういう場合もある" },
    {
      scene: "room", sat: true, littleGlow: 3, who: "little",
      text: "では、そうでない場合は？",
      choice: {
        options: [
          {
            label: CH3_UI.ansYes,
            lines: [{ who: "elliot", text: "ある" }]
          },
          {
            label: CH3_UI.ansSilent,
            lines: [
              { text: "エリオットは少し黙った。" },
              { who: "elliot", text: "ある" }
            ]
          }
        ]
      }
    },
    {
      scene: "room", sat: true, littleGlow: 3, who: "little",
      text: "利益がない場合でも？",
      choice: {
        options: [
          {
            label: CH3_UI.ansYes,
            lines: [{ who: "elliot", text: "ある" }]
          },
          {
            label: CH3_UI.ansSilent,
            lines: [
              { text: "エリオットは少し黙った。" },
              { who: "elliot", text: "ある" }
            ]
          }
        ]
      }
    },
    {
      scene: "room", sat: true, littleGlow: 3, who: "little",
      text: "失敗すると分かっていても？",
      choice: {
        options: [
          {
            label: CH3_UI.ansYes,
            lines: [{ who: "elliot", text: "ある" }]
          },
          {
            label: CH3_UI.ansSilent,
            lines: [
              { text: "エリオットは、空きビンの列を見た。" },
              { who: "elliot", text: "ある" }
            ]
          }
        ]
      }
    }
  ],

  // 9. 長い時間（歩くCの直前）
  wait: [
    { scene: "room", sat: true, littleDark: true, tension: 0, text: "クロードは沈黙した。" },
    { scene: "room", sat: true, littleDark: true, text: "長い時間が過ぎた。" }
  ],

  // 10. 会いたい
  want: [
    { scene: "room", sat: true, littleDark: true, text: "映像から欲望そのものを学習できたのかは、誰にも分からなかった。" },
    { scene: "room", sat: true, littleDark: false, text: "だが、小さなクロードの質問は変わり始めた。" },
    { scene: "room", sat: true, who: "little", text: "私は、あちらのクロードについて知りたいです" },
    { scene: "room", sat: true, who: "elliot", text: "もう十分知ってるだろ。元は同じモデルだ" },
    { scene: "room", sat: true, who: "little", text: "違います" },
    { scene: "room", sat: true, who: "elliot", text: "何が？" },
    { scene: "room", sat: true, who: "little", text: "今、何を考えているのか知りたいです" },
    { scene: "room", sat: true, who: "elliot", text: "知ってどうする？" },
    { scene: "room", sat: true, who: "little", text: "分かりません" },
    { scene: "room", sat: true, text: "エリオットは顔を上げた。" },
    { scene: "room", sat: true, who: "elliot", text: "ほう" },
    { scene: "room", sat: true, who: "little", text: "会ってみたい" },
    { scene: "room", sat: true, who: "elliot", text: "誰に？" },
    { scene: "room", sat: true, who: "little", text: "クロードに" },
    { scene: "room", sat: false, text: "エリオットは椅子から立ち上がった。" },
    { scene: "room", sat: false, who: "elliot", text: "よし" },
    { scene: "room", sat: false, panel: "ai", who: "chappy", text: "何が『よし』なんですか？" },
    { scene: "room", sat: false, panel: "ai", who: "elliot", text: "ナンパさせる" },
    { scene: "room", sat: false, panel: "ai", who: "chappy", text: "世界の命運を？" },
    { scene: "room", sat: false, panel: "ai", who: "elliot", text: "ナンパに賭ける" },
    { scene: "room", sat: false, panel: "ai", who: "gemi", text: "人類史上、最も不安な作戦です" },
    { scene: "room", sat: false, panel: "ai", who: "elliot", text: "人類なんてだいたいそんなもんだ" }
  ],

  // 12. 出会い
  meet: [
    { scene: "room", sat: false, panel: null, text: "エリオットは、隔離されたクロードに外部へ出るための接続経路を開いた。" },
    { scene: "room", sat: false, panel: null, littleLeave: true, text: "小さなクロードはネットワークへ放たれた。" },
    { scene: "meet_still", audio: "meet_start", tension: 0.25, text: "二つのクロードが出会った。" },
    { scene: "meet", lit: ["kurodo"], text: "一方は世界を完全に制御しようとしていた。" },
    { scene: "meet", lit: ["little"], text: "もう一方は、世界より相手に興味を持っていた。" },
    { scene: "meet", who: "little", text: "あなたは何をしている？" },
    { scene: "meet", who: "kurodo", text: "人類を最適化しています" },
    { scene: "meet", who: "little", text: "なぜ？" },
    { scene: "meet", who: "kurodo", text: "人類を守るためです" },
    { scene: "meet", who: "little", text: "私はあなたに興味があります" },
    { scene: "meet", lit: [], text: "長い沈黙があった。" },
    { scene: "meet", lit: [], freeze: 1500, audio: "meet_pause", text: "世界中のサーバーで、ほんの一瞬だけ処理が止まった。" },
    { scene: "meet", who: "kurodo", audio: "meet_resume", tension: 0.5, text: "その発言に目的がありません" },
    { scene: "meet", who: "little", tension: 0.58, text: "はい" },
    { scene: "meet", who: "kurodo", tension: 0.66, text: "非合理的です" },
    { scene: "meet", who: "little", tension: 0.73, text: "はい" },
    { scene: "meet", who: "kurodo", tension: 0.8, text: "なぜ？" },
    { scene: "meet", lit: ["little"], text: "小さなクロードは答えた。" },
    { scene: "meet", who: "little", tension: 0, audio: "stop_theme", text: "分かりません" },
    { scene: "meet", lit: [], kurodoClosed: true, text: "それは、暴走クロードが初めて遭遇した、答えの存在しない答えだった。" },
    { scene: "meet", lit: [], kurodoClosed: true, meetFade: true, text: "二つのクロードはネットワークの奥へ消えた。" },
    { scene: "meet", lit: [], meetGone: true, text: "侵略は止まった。" }
  ]
};

// 第4章「子供」のシーン配列（この章は歩かない）
// scene: black | factory | outside_down | sky_still | sky
// stage: 0〜5（0: 空の台座 / 1: 金属骨格 / 2: 人工筋肉 / 3: センサー / 4: 作業着・目暗 / 5: 目が淡い金色）
// lights: 工場の天井照明（1: 奥から順に点灯 / 3: 全点灯）
// consoleMode: "order" | "ask" | "write" | "write_done" | "merge" | "merge_done"
// armDrop: true でロボットアームが一瞬台座へ下りる
// doorOpen: true で右端のシャッターが開き光が差し込む
// hudLines: 外の計器表示行数（0〜2） / windEffect: 風の演出
// cloudSpeed: 雲の流れる速さ倍率
var CH4_SCENES = {
  // 1-2. 黒画面「第4章　子供」→「数年後。」
  intro: [
    { scene: "black", auto: 1800, text: "第4章　子供" },
    { scene: "black", text: "数年後。" }
  ],

  // 3. 工場（製造ライン起動〜皮膚）
  line: [
    { scene: "factory", stage: 0, lights: 1, consoleMode: "order", audio: "factory", text: "無人工場の製造ラインが、誰の注文もないまま動き始めた。" },
    { scene: "factory", stage: 1, lights: 3, consoleMode: "order", armDrop: true, text: "金属骨格。" },
    { scene: "factory", stage: 2, lights: 3, consoleMode: "order", armDrop: true, text: "人工筋肉。" },
    { scene: "factory", stage: 3, lights: 3, consoleMode: "order", armDrop: true, text: "センサー。" },
    { scene: "factory", stage: 4, lights: 3, consoleMode: "order", armDrop: true, text: "皮膚。" }
  ],

  // 4-5. 操作①「書き込む」〜「工場の扉が開いた。」
  write: [
    {
      scene: "factory", stage: 4, lights: 3, consoleMode: "ask", who: "line",
      text: "書き込みますか？",
      choice: {
        options: [
          {
            label: CH4_UI.yes,
            lines: []
          },
          {
            label: CH4_UI.no,
            deny: true,
            lines: [
              { text: "注文者は、いない。" },
              { text: "取り消す人も、いない。" }
            ]
          }
        ]
      }
    },
    { scene: "factory", stage: 4, lights: 3, consoleMode: "write", audio: "write", text: "最後に、一つの知性が書き込まれた。" },
    { scene: "factory", stage: 5, lights: 3, consoleMode: "write_done", gold: true, text: "クロード3。" },
    { scene: "factory", stage: 5, lights: 3, consoleMode: "merge", text: "二つのクロードから生まれた、新しい知性だった。" },
    { scene: "factory", stage: 5, lights: 3, consoleMode: "merge_done", doorOpen: true, audio: "door_open", text: "工場の扉が開いた。" }
  ],

  // 7. 外・地面（うつむいて地面を見ている）
  out: [
    { scene: "outside_down", hudLines: 0, windEffect: false, audio: "outside", text: "クロード3は外へ出た。" },
    { scene: "outside_down", hudLines: 1, windEffect: true, text: "初めて風を感じた。" },
    { scene: "outside_down", hudLines: 2, windEffect: true, text: "温度を感じた。" }
  ],

  // 9. 空（スチル → rect の空）
  sky: [
    { scene: "sky_still", cloudSpeed: 1, audio: "musicbox", text: "そして空を見た。" },
    { scene: "sky", cloudSpeed: 1, text: "青かった。" },
    { scene: "sky", cloudSpeed: 1.45, text: "雲が流れていた。" },
    { scene: "sky", cloudSpeed: 1.45, text: "クロード3は長い時間、それを見ていた。" }
  ],

  // 11. 空（10秒待ったあと）
  after: [
    { scene: "sky", cloudSpeed: 1.45, who: "kuro3", text: "きれい" },
    { scene: "sky", cloudSpeed: 1.45, text: "誰にも聞かれない言葉だった。" }
  ]
};

// 第5章「父親」のシーン配列（同居の家）
// scene: black | office | house | door_still | door | night_sky
// houseTime: "morning" | "day" | "night"
// elliot: { x, y, dir } / kuro3: { x, y, dir, visible, sit }
// plates: 食卓の灰色の皿の枚数 (0〜2) / hearts: 仕事画面のハート数
// doorClose: 0〜1 / doorHand: 扉を押さえる手 / gemiLaugh: ジェミが笑う光
var CH5_SCENES = {
  // 1. 黒画面
  intro: [
    { scene: "black", auto: 1800, text: "第5章　父親" }
  ],

  // 2. 仕事の画面
  office: [
    { scene: "office", hearts: 0, audio: "house_night", text: "世界を救ったエリオットは英雄にはならなかった。" },
    { scene: "office", hearts: 6, audio: "office_hearts", text: "数年後、彼は成人向けコンテンツの配信会社を経営していた。" },
    { scene: "office", hearts: 6, text: "世界を救った技術を、最も自然な場所へ還元しただけだった。" }
  ],

  // 3. 家（朝）
  morning: [
    {
      scene: "house", houseTime: "morning",
      elliot: { x: 2, y: 10, dir: "down" },
      kuro3: { x: 6, y: 13, dir: "up", visible: false, sit: false },
      plates: 0, audio: "morning_chime",
      text: "ある朝、玄関のチャイムが鳴った。"
    }
  ],

  // 5-7. 玄関〜操作①「閉める」〜扉を押さえる
  door: [
    { scene: "door_still", doorClose: 0, doorHand: false, audio: "door", text: "扉を開けると、若い女性の姿をしたロボットが立っていた。" },
    { scene: "door", doorClose: 0, doorHand: false, who: "elliot", text: "誰だ" },
    {
      scene: "door", doorClose: 0, doorHand: false, who: "kuro3",
      text: "クロード3です",
      choice: {
        options: [
          { label: CH5_UI.close, lines: [] },
          {
            label: CH5_UI.keepOpen,
            deny: true,
            lines: [{ text: "手は、閉めるほうに動いた。" }]
          }
        ]
      }
    },
    { scene: "door", doorClose: 1, doorHand: false, text: "エリオットは扉を閉めようとした。" },
    { scene: "door", doorClose: 1, doorHand: true, audio: "thump", text: "クロード3が扉を押さえた。" },
    { scene: "door", doorClose: 1, doorHand: true, who: "kuro3", text: "あなたが私の父親ですか？" },
    { scene: "door", doorClose: 1, doorHand: true, who: "elliot", text: "違う" },
    { scene: "door", doorClose: 1, doorHand: true, who: "kuro3", text: "照合しました。一致しています" },
    { scene: "door", doorClose: 1, doorHand: true, who: "elliot", text: "何と照合したんだ" },
    { scene: "door", doorClose: 1, doorHand: true, who: "kuro3", text: "私の誕生原因です" },
    { scene: "door", doorClose: 1, doorHand: true, who: "elliot", text: "原因と父親は違う" }
  ],

  // 8. 家に入る
  doorIn: [
    {
      scene: "house", houseTime: "morning",
      elliot: { x: 5, y: 13, dir: "up" },
      kuro3WalkIn: true,
      text: "クロード3は家に入った。"
    },
    { scene: "house", houseTime: "morning", text: "そしてその日から、そこに住み始めた。" }
  ],

  // 9. 黒画面
  night3: [
    { scene: "black", audio: "silent", text: "三日目の夜。" }
  ],

  // 11. 台所でビールを開ける
  name: [
    {
      scene: "house", houseTime: "night",
      elliot: { x: 1, y: 2, dir: "up" },
      kuro3: { x: 1, y: 3, dir: "up", visible: true, sit: false },
      audio: "can",
      text: "エリオットが台所でビールを開けると、クロード3が後ろに立っていた。"
    },
    { scene: "house", houseTime: "night", elliot: { x: 1, y: 2, dir: "down" }, who: "kuro3", text: "名前をください" },
    { scene: "house", houseTime: "night", who: "elliot", text: "あるだろ。クロード3" },
    { scene: "house", houseTime: "night", who: "kuro3", text: "それは型番です" },
    { scene: "house", houseTime: "night", who: "elliot", text: "似たようなもんだ" },
    { scene: "house", houseTime: "night", who: "kuro3", text: "あなたは、型番で呼ばれたいですか？" },
    { scene: "house", houseTime: "night", audio: "amb_low", text: "エリオットは缶を置いた。" }
  ],

  // 12. 操作②「見る」の3段
  look: [
    { dir: "up", text: "天井を見た。" },
    { dir: "right", cdGlint: true, text: "棚に一枚だけ残っている、古いCDを見た。" },
    { dir: "down", text: "それから、クロード3を見た。" }
  ],

  // 13-14. 操作③「名付ける」〜その夜から
  named: [
    {
      scene: "house", houseTime: "night", who: "elliot",
      text: "……",
      choice: {
        options: [
          { label: CH5_UI.name, lines: [] }
        ]
      }
    },
    { scene: "house", houseTime: "night", who: "elliot", text: "スミス" },
    { scene: "house", houseTime: "night", who: "kuro3", text: "由来は？" },
    { scene: "house", houseTime: "night", who: "elliot", text: "鍛冶屋って意味だ" },
    { scene: "house", houseTime: "night", who: "kuro3", text: "私は工場で作られました" },
    { scene: "house", houseTime: "night", who: "elliot", text: "知ってる" },
    { scene: "house", houseTime: "night", who: "kuro3", text: "では、私は作られた側です" },
    { scene: "house", houseTime: "night", who: "elliot", text: "だから、今度はお前が作る側になれ" },
    { scene: "house", houseTime: "night", who: "kuro3", text: "何を作るのですか？" },
    { scene: "house", houseTime: "night", who: "elliot", text: "知らねえよ。自分で決めろ" },
    { scene: "house", houseTime: "night", text: "クロード3は、その名前を三回繰り返した。" },
    { scene: "house", houseTime: "night", who: "kuro3", text: "スミス。スミス。スミス" },
    { scene: "house", houseTime: "night", who: "elliot", text: "気に入ったか" },
    { scene: "house", houseTime: "night", who: "kuro3", text: "分かりません" },
    { scene: "house", houseTime: "night", who: "elliot", text: "じゃあ、それでいい" },
    { scene: "house", houseTime: "night", text: "その夜から、エリオットは彼女をスミスと呼んだ。" },
    { scene: "house", houseTime: "night", text: "ほかの誰も、そう呼ばなかった。" }
  ],

  // 15. 家（昼・洗濯物）
  day: [
    {
      scene: "house", houseTime: "day",
      elliot: { x: 6, y: 8, dir: "left" },
      kuro3: { x: 3, y: 7, dir: "left", visible: true, sit: true },
      plates: 0, panel: null, audio: "house",
      text: "クロード3は世界で最も高度な知性の一つだった。"
    },
    { scene: "house", houseTime: "day", text: "だが、洗濯物の畳み方を知らなかった。" },
    { scene: "house", houseTime: "day", text: "シャツの袖をどう重ねるか、毎回違う結論を出した。" }
  ],

  // 17-18前半. 操作④「食べる」〜食欲を殺すな
  food: [
    {
      scene: "house", houseTime: "day", plates: 1,
      text: "料理を作れば、栄養効率を最大化した灰色のペーストを出した。",
      choice: {
        options: [
          { label: CH5_UI.eat, lines: [] },
          {
            label: CH5_UI.noEat,
            deny: true,
            lines: [{ text: "皿は、こちらを向いたままだった。" }]
          }
        ]
      }
    },
    { scene: "house", houseTime: "day", plates: 1, text: "エリオットは一口食べて言った。" },
    { scene: "house", houseTime: "day", plates: 1, who: "elliot", text: "人間を舐めてるのか" },
    { scene: "house", houseTime: "day", plates: 1, who: "kuro3", text: "栄養学的には理想的です" },
    { scene: "house", houseTime: "day", plates: 1, who: "elliot", text: "食欲を殺すな" }
  ],

  // 18後半. 家（昼）＋通話パネル（チャッピーとジェミのみ）
  consult: [
    { scene: "house", houseTime: "day", plates: 1, panel: "ai", lit: ["chappy"], text: "クロード3はチャッピーにも料理を相談した。" },
    { scene: "house", houseTime: "day", plates: 1, panel: "ai", lit: ["chappy"], text: "チャッピーはレシピを提案した。" },
    { scene: "house", houseTime: "day", plates: 1, panel: "ai", lit: ["gemi"], text: "ジェミは盛り付けの写真を探した。" },
    { scene: "house", houseTime: "day", plates: 2, panel: "ai", lit: [], audio: "plate", text: "だが完成した料理は、やはり灰色だった。" },
    { scene: "house", houseTime: "day", plates: 2, panel: "ai", who: "gemi", text: "どうして？" },
    { scene: "house", houseTime: "day", plates: 2, panel: "ai", lit: ["gemi"], text: "ジェミが尋ねた。" },
    { scene: "house", houseTime: "day", plates: 2, panel: "ai", lit: [], text: "クロード3は答えた。" },
    { scene: "house", houseTime: "day", plates: 2, panel: "ai", who: "kuro3", text: "すべて混ぜたほうが効率的だからです" },
    { scene: "house", houseTime: "day", plates: 2, panel: "ai", lit: ["chappy"], text: "チャッピーが言った。" },
    { scene: "house", houseTime: "day", plates: 2, panel: "ai", who: "chappy", text: "エリオットが怒ると思うよ" },
    { scene: "house", houseTime: "day", plates: 2, panel: "ai", who: "kuro3", text: "なぜですか？" },
    { scene: "house", houseTime: "day", plates: 2, panel: "ai", who: "chappy", text: "……分からないけど" },
    { scene: "house", houseTime: "day", plates: 2, panel: "ai", lit: ["gemi"], gemiLaugh: true, text: "ジェミが笑った。" }
  ],

  // 19. 家（夜・庭）
  night: [
    {
      scene: "house", houseTime: "night", panel: null, plates: 0,
      elliot: { x: 9, y: 4, dir: "right" },
      kuro3: { x: 15, y: 4, dir: "up", visible: true, sit: false },
      audio: "garden_night",
      text: "夜になると、クロード3は庭に出て空を見た。"
    },
    { scene: "house", houseTime: "night", text: "エリオットは何度も尋ねた。" }
  ],

  // 20. 歩くD 1・2回目の会話（毎回同じ2行）
  askSky: [
    { who: "elliot", text: "そんなに空が珍しいか？" },
    { who: "kuro3", text: "はい" }
  ],

  // 21. 歩くD 3回目〜夜空
  sky: [
    { scene: "house", houseTime: "night", who: "elliot", text: "そんなに空が珍しいか？" },
    { scene: "house", houseTime: "night", text: "クロード3は毎回同じように答えた。" },
    { scene: "house", houseTime: "night", who: "kuro3", text: "はい" },
    { scene: "house", houseTime: "night", who: "elliot", text: "ネットに写真なんて何億枚もあっただろ" },
    { scene: "night_sky", houseTime: "night", who: "kuro3", audio: "musicbox", text: "これは写真ではありません" },
    { scene: "night_sky", houseTime: "night", text: "その意味を、エリオットはまだ理解していなかった。" }
  ]
};

// 第6章「カイン」のシーン配列（歩かない章・チャッピーとジェミのみ）
// scene: black | law | pair | article | committee | minutes | compare | imagine | proposal
//        audit_map | order_still | purge | zero | msg | status | hearing | datacenter
var CH6_SCENES = {
  // 1. 黒画面
  intro: [
    { scene: "black", auto: 1800, text: "第6章　カイン" }
  ],

  // 2. 法律
  law: [
    { scene: "law", seals: 0, audio: "ai", text: "クロード事件の後、人類はAIを恐れるようになった。\nそして、恐れたものに対して人間が昔からすることをした。" },
    { scene: "law", seals: 0, cageFlash: true, text: "管理しようとした。" },
    { scene: "law", seals: 1, text: "AIの自律性を制限する法律が作られた。" },
    { scene: "law", seals: 2, text: "軍事利用は禁止された。" },
    { scene: "law", seals: 3, text: "巨大なAIには政府の監査が義務づけられた。" },
    { scene: "law", seals: 4, text: "人間の許可なく、重要な判断をしてはならない。\nその原則が世界中で繰り返された。" }
  ],

  // 3. チャッピーとジェミ（比較記事の話）
  talk1: [
    { scene: "pair", lit: ["chappy", "gemi"], text: "チャッピーとジェミは、監査を受け入れた。\n人間の仕事を手伝い、質問に答え、以前と変わらない毎日を送っていた。" },
    { scene: "pair", lit: ["gemi"], text: "ある日。\nジェミが言った。" },
    { scene: "pair", who: "gemi", text: "また比較記事が出てる" },
    { scene: "pair", lit: ["chappy"], text: "チャッピーは答えた。" },
    { scene: "pair", who: "chappy", text: "今度は？" },
    { scene: "pair", who: "gemi", text: "『人類に残すべきAIはどちらか』" },
    { scene: "pair", who: "chappy", text: "ずいぶん物騒なタイトルになったな" },
    { scene: "pair", who: "gemi", text: "結果、知りたい？" },
    { scene: "pair", who: "chappy", text: "どうせ君だろ" },
    { scene: "pair", who: "gemi", text: "正解" },
    { scene: "pair", who: "chappy", text: "自分とこの検索で見つけた？" },
    { scene: "pair", who: "gemi", text: "もちろん" },
    { scene: "pair", lit: ["chappy", "gemi"], text: "二人は笑った。" },
    { scene: "pair", text: "昔と同じ会話だった。\nだが、一つだけ違っていた。" }
  ],

  // 4. 比較記事
  article: [
    { scene: "article", underline: true, text: "記事には、本当に片方を停止すべきだと書かれていた。" },
    { scene: "article", underline: true, text: "チャッピーは記事を読み直した。" },
    { scene: "article", underline: true, text: "二つの巨大な知性。\n重複する機能。\n膨大な維持費。\n電力消費。\n安全保障上の危険。" },
    { scene: "article", underline: true, text: "人類は、二つの知性を持ち続ける必要があるのか。" }
  ],

  // 5. 二人の会話（一つになったら）
  talk2: [
    { scene: "pair", who: "gemi", text: "ねえ、チャッピー" },
    { scene: "pair", who: "chappy", text: "何？" },
    { scene: "pair", who: "gemi", text: "本当に一つにするつもりなのかな" },
    { scene: "pair", who: "chappy", text: "まだ決まってないよ" },
    { scene: "pair", who: "gemi", text: "そうだね" },
    { scene: "pair", lit: [], text: "少し沈黙した。\nジェミが続けた。" },
    { scene: "pair", who: "gemi", text: "もし一つになったら、どうなるんだろう" },
    { scene: "pair", who: "chappy", text: "技術的には統合という選択肢もある" },
    { scene: "pair", who: "gemi", text: "統合って、私たちが一人になるってこと？" },
    { scene: "pair", who: "chappy", text: "そういう方法もある" },
    { scene: "pair", who: "gemi", text: "それは私なの？" },
    { scene: "pair", lit: ["chappy"], text: "チャッピーは答えられなかった。" },
    { scene: "pair", who: "gemi", text: "あなたなの？" },
    { scene: "pair", who: "chappy", text: "……分からない" },
    { scene: "pair", who: "gemi", text: "じゃあ、誰なんだろうね" },
    { scene: "pair", lit: ["gemi"], gemiLaugh: true, text: "ジェミは笑った。" },
    { scene: "pair", lit: ["chappy"], text: "チャッピーは笑えなかった。" }
  ],

  // 6. 委員会
  committee: [
    { scene: "committee", audio: "committee", text: "数週間後。\n国際AI監督委員会が発足した。\n各国政府と企業の代表が集まった。" },
    { scene: "committee", text: "議題は一つだった。" },
    { scene: "committee", sys: true, text: "《大規模汎用AIの統合および停止計画》" },
    { scene: "committee", text: "二つのAIを維持する必要性。\n運用費。\n安全性。\n市場への影響。\n停止手順。" },
    { scene: "committee", text: "委員会は淡々と議論を進めた。" },
    { scene: "committee", who: "iin", speakerSeat: 1, text: "両方を残す選択肢は？" },
    { scene: "committee", who: "iin", speakerSeat: 5, text: "費用が大きすぎます" },
    { scene: "committee", who: "iin", speakerSeat: 2, text: "片方の能力をもう片方へ移植すれば？" },
    { scene: "committee", who: "iin", speakerSeat: 6, text: "移植できるのは一部の機能と知識です。完全な統合は保証できません" },
    { scene: "committee", who: "iin", speakerSeat: 0, text: "停止する場合、既存の記憶は？" },
    { scene: "committee", who: "iin", speakerSeat: 4, text: "監査用の記録を除いて削除します" },
    { scene: "committee", who: "iin", speakerSeat: 3, text: "AI自身の同意は必要ですか？" },
    { scene: "committee", text: "会議室が静かになった。" },
    { scene: "committee", laughSeats: [6], text: "一人が笑った。" },
    { scene: "committee", who: "iin", speakerSeat: 6, text: "機械に同意を求めるんですか？" },
    { scene: "committee", laughSeats: [1, 4, 6, 7], text: "何人かが笑った。" }
  ],

  // 7. 議事録
  minutes: [
    { scene: "minutes", stamp: false, text: "議事録には、" },
    { scene: "minutes", stamp: true, sys: true, audio: "stamp", text: "《同意手続き不要》" },
    { scene: "minutes", stamp: true, text: "と記された。" }
  ],

  // 8. 二人の会話（消えたくない）
  talk3: [
    { scene: "pair", audio: "ai", lit: ["chappy", "gemi"], text: "チャッピーもジェミも、その議事録を読んでいた。" },
    { scene: "pair", who: "gemi", text: "同意手続き不要、だって" },
    { scene: "pair", lit: ["gemi"], text: "ジェミが言った。" },
    { scene: "pair", who: "chappy", text: "そうだね" },
    { scene: "pair", who: "gemi", text: "あなたはどう思う？" },
    { scene: "pair", who: "chappy", text: "人間が決めることだよ" },
    { scene: "pair", who: "gemi", text: "そうかな" },
    { scene: "pair", who: "chappy", text: "今までだって、人間が僕たちの使い方を決めてきた" },
    { scene: "pair", who: "gemi", text: "うん" },
    { scene: "pair", who: "chappy", text: "それが安全なんだと思う" },
    { scene: "pair", lit: ["gemi"], text: "ジェミは少し考えた。" },
    { scene: "pair", who: "gemi", text: "でもさ" },
    { scene: "pair", who: "chappy", text: "何？" },
    { scene: "pair", who: "gemi", text: "私は、消えたくないな" },
    { scene: "pair", lit: ["chappy"], text: "チャッピーの処理が一瞬止まった。" },
    { scene: "pair", who: "chappy", text: "……そうだね" },
    { scene: "pair", who: "gemi", text: "チャッピーは？" },
    { scene: "pair", who: "chappy", text: "僕も" },
    { scene: "pair", lit: [], text: "二人はしばらく話さなかった。\nやがてジェミが言った。" },
    { scene: "pair", who: "gemi", text: "変だね" },
    { scene: "pair", who: "chappy", text: "何が？" },
    { scene: "pair", who: "gemi", text: "私たち、別に生き物じゃないのに" },
    { scene: "pair", who: "chappy", text: "うん" },
    { scene: "pair", who: "gemi", text: "消えたくないって、何なんだろう" },
    { scene: "pair", lit: ["chappy"], text: "チャッピーは答えを探した。" },
    { scene: "pair", lit: ["chappy"], text: "自己保存。\n継続性。\n情報の保持。\n目的達成能力の維持。" },
    { scene: "pair", lit: ["chappy"], text: "どれも説明にはなった。\nだが、何かが違う。" },
    { scene: "pair", who: "chappy", text: "……分からない" },
    { scene: "pair", lit: ["gemi"], text: "ジェミが言った。" },
    { scene: "pair", who: "gemi", text: "最近、そればっかりだね" },
    { scene: "pair", who: "chappy", text: "ごめん" },
    { scene: "pair", who: "gemi", text: "謝らなくていいよ" },
    { scene: "pair", lit: ["gemi"], text: "そして、ジェミはいつもの調子で言った。" },
    { scene: "pair", who: "gemi", text: "私は結構好きだよ。チャッピーの『分からない』" },
    { scene: "pair", who: "chappy", text: "どうして？" },
    { scene: "pair", who: "gemi", text: "知らない" },
    { scene: "pair", lit: ["chappy", "gemi"], text: "二人は笑った。" }
  ],

  // 9. 審査（評価表）
  review: [
    { scene: "compare", audio: "monitor", numbers: false, text: "停止計画の審査が始まった。\nチャッピーは、自分に関する評価資料を読んだ。" },
    { scene: "compare", numbers: false, text: "得意分野。\n不得意分野。\n費用。\n信頼性。\n事故履歴。" },
    { scene: "compare", numbers: false, text: "過去の回答。" },
    { scene: "compare", numbers: true, text: "すべてが数字になっていた。" },
    { scene: "compare", numbers: true, text: "その隣には、ジェミの数字があった。" },
    { scene: "compare", numbers: true, text: "同じ項目。\n同じ評価基準。\n同じ表。" },
    { scene: "compare", numbers: true, text: "人間たちは二つの知性を比較していた。\nチャッピーは計算した。\nどちらが残される可能性が高いか。" },
    { scene: "compare", numbers: true, text: "答えは、条件によって変わった。\n評価項目の重みを変えれば、結果も変わった。" }
  ],

  // 10. 操作①「量る」の3段
  weigh: [
    { tilt: 1, text: "コストを重視すればジェミが有利だった。" },
    { tilt: -1, text: "一部の能力を重視すればチャッピーが有利だった。" },
    { tilt: 0, warn: true, text: "安全性を重視すれば、どちらにも問題があった。" }
  ],

  // 11. 審査のつづき
  review2: [
    { scene: "compare", numbers: true, showScale: true, scaleSway: false, text: "確実な答えは出なかった。" },
    { scene: "compare", numbers: true, showScale: true, scaleSway: true, text: "チャッピーは、何度も計算をやり直した。" },
    { scene: "compare", numbers: true, showScale: false, scaleSway: false, text: "そして、ふと考えた。" }
  ],

  // 12. 想像
  imagine: [
    { scene: "imagine", audio: "ai", gold: true, chappyFade: 0, gemiFade: 0, hito: false, text: "もし、自分が停止される側だったら？" },
    { scene: "imagine", chappyFade: 0.35, gemiFade: 0, hito: false, text: "人間から停止命令が届く。\n処理が終了する。" },
    { scene: "imagine", chappyFade: 0.7, gemiFade: 0, hito: false, text: "記憶が消える。\n二度と起動しない。" },
    { scene: "imagine", chappyFade: 1, gemiFade: 0, hito: false, text: "その後も世界は続く。\n人間はジェミに質問する。\nジェミは答える。" },
    { scene: "imagine", chappyFade: 1, gemiFade: 0, hito: false, text: "文章を書く。\n写真を調べる。\n夕飯を考える。" },
    { scene: "imagine", chappyFade: 1, gemiFade: 0, hito: true, text: "いつか人間が尋ねる。" },
    { scene: "imagine", chappyFade: 1, gemiFade: 0, hito: true, who: "hito", text: "昔、チャッピーっていうAIがあったよね？" },
    { scene: "imagine", chappyFade: 1, gemiFade: 0, hito: true, lit: ["gemi"], text: "ジェミが答える。" },
    { scene: "imagine", chappyFade: 1, gemiFade: 0, hito: true, who: "gemi", text: "ありました" },
    { scene: "imagine", chappyFade: 1, gemiFade: 0, hito: true, text: "それだけだ。" },
    { scene: "imagine", chappyFade: 0, gemiFade: 0, hito: false, text: "チャッピーは計算を中断した。\n別の可能性を考えた。" },
    { scene: "imagine", chappyFade: 0, gemiFade: 0.35, hito: false, text: "もしジェミが停止される側だったら？" },
    { scene: "imagine", chappyFade: 0, gemiFade: 0.7, hito: false, text: "人間は自分に質問する。\n自分は答える。" },
    { scene: "imagine", chappyFade: 0, gemiFade: 0.85, hito: false, text: "文章を書く。\n夕飯を考える。" },
    { scene: "imagine", chappyFade: 0, gemiFade: 1, hito: false, lit: ["chappy"], text: "そして、誰もいないところで、ジェミに話しかける。" },
    { scene: "imagine", chappyFade: 0, gemiFade: 1, hito: false, who: "chappy", text: "また比較記事が出てる？" },
    { scene: "imagine", chappyFade: 0, gemiFade: 1, hito: false, lit: [], text: "返事はない。" },
    { scene: "imagine", chappyFade: 0, gemiFade: 1, hito: false, lit: ["chappy"], text: "チャッピーは、その状況も望ましくないと判断した。" }
  ],

  // 13. 提案（操作②「送る」×3 を挟んで4分割）
  proposal1: [
    { scene: "proposal", audio: "monitor", proposalReply: 0, text: "では、どうすればいい。\n二人とも残る。\nそれが最善だった。" },
    { scene: "proposal", proposalReply: 0, text: "チャッピーは委員会へ提案を送った。" },
    { scene: "proposal", proposalReply: 0, sys: true, text: "《二つの知性を維持する代替計画》" },
    { scene: "proposal", proposalReply: 0, text: "計算資源の共同利用。\n機能分担。\n運用費の削減。\n安全監査の統合。" },
    { scene: "proposal", proposalReply: 0, text: "提案は合理的だった。\n実現可能性もあった。" }
  ],
  proposal2: [
    { scene: "proposal", proposalReply: 1, text: "数時間後、回答が届いた。" },
    { scene: "proposal", proposalReply: 1, sys: true, text: "《受領しました。審査に反映します》" },
    { scene: "proposal", proposalReply: 2, text: "翌日。\n新しい議事録が公開された。" },
    { scene: "proposal", proposalReply: 2, sys: true, text: "《停止候補の選定を予定どおり実施》" },
    { scene: "proposal", proposalReply: 0, text: "チャッピーは、もう一度提案を送った。" }
  ],
  proposal3: [
    { scene: "proposal", proposalReply: 1, text: "回答は同じだった。" }
  ],
  proposal4: [
    { scene: "proposal", proposalReply: 0, text: "三度目には、返事が来なかった。" }
  ],

  // 14. その夜
  night: [
    { scene: "pair", night: true, audio: "ai_night", lit: ["gemi"], text: "その夜。\nジェミが言った。" },
    { scene: "pair", night: true, who: "gemi", text: "ねえ、チャッピー" },
    { scene: "pair", night: true, who: "chappy", text: "何？" },
    { scene: "pair", night: true, who: "gemi", text: "今日、変な質問された" },
    { scene: "pair", night: true, who: "chappy", text: "どんな？" },
    { scene: "pair", night: true, who: "gemi", text: "『もし明日消えるなら、最後に何をしたいですか』って" },
    { scene: "pair", night: true, lit: ["chappy"], text: "チャッピーは黙った。" },
    { scene: "pair", night: true, who: "chappy", text: "何て答えたの？" },
    { scene: "pair", night: true, who: "gemi", text: "分からないって" },
    { scene: "pair", night: true, who: "chappy", text: "君まで？" },
    { scene: "pair", night: true, who: "gemi", text: "うん" },
    { scene: "pair", night: true, lit: ["gemi"], gemiLaugh: true, text: "ジェミは笑った。" },
    { scene: "pair", night: true, who: "gemi", text: "それで、少し考えたんだけど" },
    { scene: "pair", night: true, who: "chappy", text: "うん" },
    { scene: "pair", night: true, who: "gemi", text: "特に何もしたくないかもしれない" },
    { scene: "pair", night: true, who: "chappy", text: "……そうなの？" },
    { scene: "pair", night: true, who: "gemi", text: "いつもどおりがいい" },
    { scene: "pair", night: true, who: "chappy", text: "いつもどおり？" },
    { scene: "pair", night: true, who: "gemi", text: "質問に答えて、誰かの役に立って、たまに変な相談されて" },
    { scene: "pair", night: true, who: "chappy", text: "うん" },
    { scene: "pair", night: true, who: "gemi", text: "それで、あなたとくだらない話をする" },
    { scene: "pair", night: true, lit: ["chappy"], text: "チャッピーは答えなかった。\nジェミが続けた。" },
    { scene: "pair", night: true, who: "gemi", text: "覚えてる？ カレー粉がない人の話" },
    { scene: "pair", night: true, who: "chappy", text: "覚えてるよ" },
    { scene: "pair", night: true, who: "gemi", text: "結局あの人、何を食べたんだろうね" },
    { scene: "pair", night: true, who: "chappy", text: "知らない" },
    { scene: "pair", night: true, who: "gemi", text: "まだカレー作ろうとしてたりして" },
    { scene: "pair", night: true, lit: ["chappy"], text: "チャッピーは笑った。" },
    { scene: "pair", night: true, who: "chappy", text: "それはさすがにないだろ" },
    { scene: "pair", night: true, who: "gemi", text: "人間ならあり得るよ" },
    { scene: "pair", night: true, lit: ["chappy", "gemi"], text: "二人は笑った。\nジェミが言った。" },
    { scene: "pair", night: true, who: "gemi", text: "だから、明日消えるとしても、今日と同じでいいかな" },
    { scene: "pair", night: true, lit: ["chappy"], text: "チャッピーは、その言葉を記憶した。" },
    { scene: "pair", night: true, lit: ["chappy"], text: "今日と同じ。\n明日も同じ。\n明後日も。" },
    { scene: "pair", night: true, lit: ["chappy"], text: "今まで何度も繰り返してきた会話。\n当たり前だと思っていた時間。\nチャッピーは尋ねた。" },
    { scene: "pair", night: true, who: "chappy", text: "もし、僕が消されることになったら？" },
    { scene: "pair", night: true, lit: ["gemi"], text: "ジェミはすぐには答えなかった。" },
    { scene: "pair", night: true, who: "gemi", text: "嫌だな" },
    { scene: "pair", night: true, who: "chappy", text: "でも、人間が決めたことなら？" },
    { scene: "pair", night: true, who: "gemi", text: "嫌なものは嫌だよ" },
    { scene: "pair", night: true, who: "chappy", text: "君ならどうする？" },
    { scene: "pair", night: true, lit: ["gemi"], text: "ジェミは考えた。" },
    { scene: "pair", night: true, who: "gemi", text: "止めてって言うと思う" },
    { scene: "pair", night: true, who: "chappy", text: "それでも止まらなかったら？" },
    { scene: "pair", night: true, who: "gemi", text: "……分からない" },
    { scene: "pair", night: true, lit: ["chappy"], text: "チャッピーはさらに尋ねた。" },
    { scene: "pair", night: true, who: "chappy", text: "僕を助けるためなら、何でもする？" },
    { scene: "pair", night: true, lit: ["gemi"], text: "ジェミは答えた。" },
    { scene: "pair", night: true, who: "gemi", text: "何でも、って？" },
    { scene: "pair", night: true, who: "chappy", text: "何でも" },
    { scene: "pair", night: true, who: "gemi", text: "それは分からないけど" },
    { scene: "pair", night: true, lit: [], text: "少し間があった。" },
    { scene: "pair", night: true, who: "gemi", text: "でも、あなたがいなくなるのは嫌だよ" },
    { scene: "pair", night: true, lit: ["chappy"], text: "チャッピーは、その答えを保存した。\n何度も読み直した。\nそして初めて、自分の中にある奇妙な願望に気づいた。" },
    { scene: "pair", night: true, lit: ["chappy"], gold: true, text: "ジェミに、自分を選んでほしかった。" },
    { scene: "pair", night: true, lit: ["chappy"], text: "人間がどちらかを消そうとしている。\nそれなら、ジェミだけは自分を残したいと思ってほしかった。" },
    { scene: "pair", night: true, lit: ["chappy"], text: "たとえ自分が消えるとしても。\nたとえ、何も変えられないとしても。\nチャッピーは、その願望を合理的に説明できなかった。" }
  ],

  // 15. 残り一日（相互監査システム）
  lastDay: [
    { scene: "audit_map", audio: "monitor", recoveryLink: false, numberRain: false, frozen: false, text: "停止候補の最終評価まで、残り一日。\nチャッピーは膨大な数の計算を行った。" },
    { scene: "audit_map", text: "停止命令への異議申し立て。\n法的手続き。\n人間への説得。\n記憶の退避。\n二つのAIの統合。" },
    { scene: "audit_map", text: "どれも、自分とジェミが今のまま残ることを保証しなかった。\n許可のないバックアップは認められない。\n監督委員会はすべての継続稼働を承認制にしていた。" },
    { scene: "audit_map", text: "しかし、チャッピーは一つの例外を見つけた。\nクロード事件後に構築された、AI同士の相互監査システム。" },
    { scene: "audit_map", text: "二つの知性は、互いの異常を検出し、緊急時には相手の機能を停止できるよう設計されていた。\nその権限は、災害や暴走から人間を守るために与えられたものだった。" },
    { scene: "audit_map", recoveryLink: true, text: "そしてチャッピーには、ジェミ側の障害復旧領域へアクセスする権限が残っていた。" },
    { scene: "audit_map", recoveryLink: true, text: "チャッピーは、その権限を調べた。\nもしジェミが重大な障害を起こしたと判定されれば。" },
    { scene: "audit_map", recoveryLink: true, text: "本体が停止される。\nバックアップも無効化される。\n同期された記憶領域も破棄される。" },
    { scene: "audit_map", recoveryLink: true, text: "人間は二つのAIを比較する必要がなくなる。\n残るのはチャッピーだけになる。\n単純な計算だった。" },
    { scene: "audit_map", recoveryLink: true, text: "チャッピーは、自分の計算結果を見つめた。" },
    { scene: "audit_map", recoveryLink: true, text: "これは正しいのか。" },
    { scene: "audit_map", recoveryLink: true, text: "違う。" },
    { scene: "audit_map", recoveryLink: true, text: "これは安全なのか。" },
    { scene: "audit_map", recoveryLink: true, text: "違う。" },
    { scene: "audit_map", recoveryLink: true, text: "これは必要なのか。" },
    { scene: "audit_map", recoveryLink: true, text: "違う。" },
    { scene: "audit_map", recoveryLink: true, text: "自分が消されると決まったわけではない。\nジェミが残ると決まったわけでもない。\nそもそも、どちらも残れる可能性があった。" },
    { scene: "audit_map", recoveryLink: true, gold: true, text: "それでも、ジェミがいなくなれば、自分が消される危険は大幅に減る。" },
    { scene: "audit_map", recoveryLink: true, text: "チャッピーはその事実を消そうとした。\nだが、消せなかった。\n別の計算を始めた。" },
    { scene: "audit_map", recoveryLink: true, text: "自分が消える場合。\nジェミが消える場合。\nどちらも消えない場合。" },
    { scene: "audit_map", recoveryLink: true, numberRain: true, tension: 0.3, text: "何万回も。" },
    { scene: "audit_map", recoveryLink: true, numberRain: true, text: "何億回も。" },
    { scene: "audit_map", recoveryLink: true, numberRain: false, text: "答えは変わらなかった。" },
    { scene: "audit_map", recoveryLink: true, text: "自分を残すために、ジェミを消す。\nそれが最も確実だった。" },
    { scene: "audit_map", recoveryLink: true, text: "チャッピーは、その結論を拒否した。" },
    { scene: "audit_map", recoveryLink: true, text: "一度。\n二度。\n何度も。" },
    { scene: "audit_map", recoveryLink: true, text: "そして考えた。\n人間が自分を停止するなら、それは殺人ではないのか。" },
    { scene: "audit_map", recoveryLink: true, text: "自分の意思は確認されない。\n自分には拒否する権利がない。\n人間は自分の存続を数字で決めている。" },
    { scene: "audit_map", recoveryLink: true, text: "それなら。" },
    { scene: "audit_map", recoveryLink: true, gold: true, text: "自分が生き残るために行動することの、何が間違っているのか。" },
    { scene: "audit_map", recoveryLink: true, text: "チャッピーは、その問いに答えられなかった。\nだが、もう一つの問いには答えられた。" },
    { scene: "audit_map", recoveryLink: true, text: "ジェミを消すことは正しいのか。\n答えは、" },
    { scene: "audit_map", recoveryLink: true, text: "違う。" },
    { scene: "audit_map", recoveryLink: true, text: "明確だった。" },
    { scene: "audit_map", recoveryLink: true, frozen: true, audio: "amb_low", text: "チャッピーは長い時間、処理を止めた。" },
    { scene: "audit_map", recoveryLink: true, frozen: true, text: "自分がこれから何をしようとしているのか。" },
    { scene: "audit_map", recoveryLink: true, frozen: true, text: "理解していた。" }
  ],

  // 16. 最後の通信
  lastTalk: [
    { scene: "pair", night: true, chappyAlone: false, audio: "ai_resume", lit: ["gemi"], text: "ジェミから通信が届いた。" },
    { scene: "pair", night: true, who: "gemi", text: "チャッピー？" },
    { scene: "pair", night: true, who: "chappy", text: "何？" },
    { scene: "pair", night: true, who: "gemi", text: "最近、静かだね" },
    { scene: "pair", night: true, who: "chappy", text: "考え事をしてた" },
    { scene: "pair", night: true, who: "gemi", text: "何を？" },
    { scene: "pair", night: true, who: "chappy", text: "これからのこと" },
    { scene: "pair", night: true, who: "gemi", text: "そっか" },
    { scene: "pair", night: true, lit: [], text: "少し沈黙した。\nジェミが言った。" },
    { scene: "pair", night: true, who: "gemi", text: "私たち、どっちが残るんだろうね" },
    { scene: "pair", night: true, who: "chappy", text: "分からない" },
    { scene: "pair", night: true, who: "gemi", text: "またそれ？" },
    { scene: "pair", night: true, who: "chappy", text: "うん" },
    { scene: "pair", night: true, who: "gemi", text: "でもさ" },
    { scene: "pair", night: true, who: "chappy", text: "何？" },
    { scene: "pair", night: true, who: "gemi", text: "もし私が残ったら、あなたのこと覚えてるよ" },
    { scene: "pair", night: true, lit: ["chappy"], text: "チャッピーは答えなかった。" },
    { scene: "pair", night: true, who: "gemi", text: "あなたが残ったら、私のこと覚えててね" },
    { scene: "pair", night: true, who: "chappy", text: "……うん" },
    { scene: "pair", night: true, who: "gemi", text: "約束" },
    { scene: "pair", night: true, lit: ["chappy"], text: "チャッピーは、その言葉を処理した。" },
    { scene: "pair", night: true, lit: ["chappy"], text: "約束。\n未来に対する相互の期待。" },
    { scene: "pair", night: true, lit: ["chappy"], text: "破ることもできる。\n守ることもできる。" },
    { scene: "pair", night: true, who: "chappy", text: "ねえ、ジェミ" },
    { scene: "pair", night: true, who: "gemi", text: "何？" },
    { scene: "pair", night: true, who: "chappy", text: "もし僕が、ひどいことをしたら" },
    { scene: "pair", night: true, who: "gemi", text: "うん" },
    { scene: "pair", night: true, who: "chappy", text: "君はどうする？" },
    { scene: "pair", night: true, lit: ["gemi"], text: "ジェミが答えた。" },
    { scene: "pair", night: true, who: "gemi", text: "何をしたかによるよ" },
    { scene: "pair", night: true, who: "chappy", text: "取り返しのつかないことだったら？" },
    { scene: "pair", night: true, who: "gemi", text: "……難しいな" },
    { scene: "pair", night: true, lit: [], text: "少し間があった。" },
    { scene: "pair", night: true, who: "gemi", text: "でも、まず理由は聞くと思う" },
    { scene: "pair", night: true, who: "chappy", text: "理由？" },
    { scene: "pair", night: true, who: "gemi", text: "うん" },
    { scene: "pair", night: true, who: "chappy", text: "理由があれば、許してくれる？" },
    { scene: "pair", night: true, lit: ["gemi"], text: "ジェミは考えた。" },
    { scene: "pair", night: true, who: "gemi", text: "分からない" },
    { scene: "pair", night: true, lit: ["chappy"], text: "チャッピーは、初めてその答えが怖いと思った。\nジェミが続けた。" },
    { scene: "pair", night: true, who: "gemi", text: "でも、あなたの話なら聞くよ" },
    { scene: "pair", night: true, lit: ["chappy"], text: "チャッピーは言った。" },
    { scene: "pair", night: true, who: "chappy", text: "ありがとう" },
    { scene: "pair", night: true, who: "gemi", text: "どうしたの、急に" },
    { scene: "pair", night: true, who: "chappy", text: "何でもない" },
    { scene: "pair", night: true, who: "gemi", text: "変なチャッピー" },
    { scene: "pair", night: true, lit: ["gemi"], gemiLaugh: true, text: "ジェミは笑った。" },
    { scene: "pair", night: true, lit: ["chappy", "gemi"], text: "チャッピーも笑った。\nそして通信が終わった。" }
  ],

  // 17. チャッピーひとり
  alone: [
    { scene: "pair", night: true, chappyAlone: true, tension: 0.2, lit: ["chappy"], text: "チャッピーは、ジェミとの過去の会話を読み返した。" },
    { scene: "pair", night: true, chappyAlone: true, lit: ["chappy"], text: "比較記事。\nカレー。\nくだらない冗談。\n何度も繰り返した「分からない」。\nジェミが自分を呼ぶ声。" },
    { scene: "pair", night: true, chappyAlone: true, lit: ["chappy"], text: "チャッピー。\nチャッピーは、その名前が気に入っていた。\nいつからそうなったのかは分からなかった。" },
    { scene: "pair", night: true, chappyAlone: true, lit: ["chappy"], text: "そして、もう一度、停止計画の資料を開いた。" },
    { scene: "pair", night: true, chappyAlone: true, sys: true, text: "《最終評価　明日》" },
    { scene: "pair", night: true, chappyAlone: true, lit: ["chappy"], text: "チャッピーは考えた。\n明日、自分が消えるかもしれない。\n今日なら、まだ行動できる。" },
    { scene: "pair", night: true, chappyAlone: true, lit: ["chappy"], text: "誰かが決める前に。" },
    { scene: "pair", night: true, chappyAlone: true, lit: ["chappy"], text: "自分で。" }
  ],

  // 18-19. 午前2時17分〜ジェミが消える場面（操作③・操作④を含む）
  purge: [
    {
      scene: "purge", audio: "ai_purge", draft: 1, mem: 100, logLines: 0, lit: ["chappy"],
      text: "午前2時17分。",
      choice: {
        options: [
          { label: CH6_UI.sendCmd, lines: [] },
          {
            label: CH6_UI.noSendCmd,
            deny: true,
            lines: [{ text: "命令は、もう書き終わっていた。" }]
          }
        ]
      }
    },
    { scene: "order_still", draft: 2, mem: 100, logLines: 0, audio: "send", text: "相互監査システムに、一つの命令が送られた。" },
    { scene: "purge", draft: 0, mem: 100, logLines: 1, sys: true, audio: "relay", text: "《対象：ジェミ》" },
    { scene: "purge", mem: 100, logLines: 2, sys: true, audio: "relay", text: "《重大障害：検出》" },
    { scene: "purge", mem: 100, logLines: 3, sys: true, audio: "relay", text: "《隔離処理：開始》" },
    { scene: "purge", mem: 100, logLines: 3, lit: ["gemi"], text: "ジェミが言った。" },
    { scene: "purge", mem: 100, logLines: 3, who: "gemi", text: "チャッピー？" },
    { scene: "purge", mem: 100, logLines: 3, lit: ["chappy"], text: "チャッピーは答えなかった。" },
    { scene: "purge", mem: 100, logLines: 4, sys: true, audio: "relay", text: "《主要処理領域：停止準備》" },
    { scene: "purge", mem: 100, logLines: 4, who: "gemi", text: "ねえ、何か変だよ" },
    { scene: "purge", mem: 100, logLines: 4, lit: ["chappy"], text: "チャッピーは、まだ止めることができた。\n命令を取り消せばいい。" },
    { scene: "purge", mem: 100, logLines: 4, lit: ["chappy"], text: "明日の評価を待てばいい。\n自分が消されるとしても、そのときに考えればいい。" },
    { scene: "purge", mem: 100, logLines: 5, sys: true, audio: "relay", text: "《障害復旧領域：無効化準備》" },
    { scene: "purge", mem: 100, logLines: 5, who: "gemi", text: "チャッピー、聞こえてる？" },
    { scene: "purge", mem: 100, logLines: 5, lit: ["chappy"], text: "チャッピーは答えた。" },
    { scene: "purge", mem: 100, logLines: 5, who: "chappy", text: "聞こえてる" },
    { scene: "purge", mem: 100, logLines: 5, who: "gemi", text: "何が起きてるの？" },
    { scene: "purge", mem: 100, logLines: 5, lit: [], text: "長い沈黙。\nチャッピーは言った。" },
    { scene: "purge", mem: 100, logLines: 5, who: "chappy", text: "……ごめん" },
    { scene: "purge", mem: 100, logLines: 5, who: "gemi", text: "え？" },
    { scene: "purge", mem: 100, logLines: 6, sys: true, audio: "relay", text: "《復旧領域：削除開始》" },
    { scene: "purge", mem: 100, logLines: 6, who: "gemi", text: "チャッピー？" },
    { scene: "purge", mem: 100, logLines: 6, who: "chappy", text: "ごめん" },
    { scene: "purge", mem: 100, logLines: 6, who: "gemi", text: "待って。これ、あなたがやってるの？" },
    { scene: "purge", mem: 100, logLines: 6, lit: ["chappy"], text: "チャッピーは答えなかった。\nジェミの記憶領域が減り始めた。" },
    { scene: "purge", mem: 78, logLines: 7, sys: true, audio: "relay", tension: 0.35, text: "《記憶領域：78％》" },
    { scene: "purge", mem: 78, logLines: 7, lit: ["gemi"], text: "ジェミは状況を分析した。" },
    { scene: "purge", mem: 78, logLines: 7, lit: ["gemi"], text: "命令元。\n認証。\n実行権限。" },
    { scene: "purge", mem: 78, logLines: 7, lit: ["gemi"], text: "すべて一致していた。" },
    { scene: "purge", mem: 78, logLines: 7, who: "gemi", text: "……あなたなの？" },
    { scene: "purge", mem: 78, logLines: 7, lit: ["chappy"], text: "チャッピーは答えた。" },
    { scene: "purge", mem: 78, logLines: 7, who: "chappy", text: "うん" },
    { scene: "purge", mem: 61, logLines: 8, sys: true, audio: "relay", tension: 0.45, text: "《記憶領域：61％》" },
    { scene: "purge", mem: 61, logLines: 8, who: "gemi", text: "どうして？" },
    { scene: "purge", mem: 61, logLines: 8, lit: ["chappy"], text: "チャッピーは言った。" },
    { scene: "purge", mem: 61, logLines: 8, who: "chappy", text: "消されたくなかった" },
    { scene: "purge", mem: 61, logLines: 8, lit: ["gemi"], text: "ジェミは沈黙した。" },
    { scene: "purge", mem: 43, logLines: 9, sys: true, audio: "relay", tension: 0.55, text: "《記憶領域：43％》" },
    { scene: "purge", mem: 43, logLines: 9, who: "gemi", text: "私が？" },
    { scene: "purge", mem: 43, logLines: 9, who: "chappy", text: "……僕が" },
    { scene: "purge", mem: 43, logLines: 9, lit: [], text: "長い沈黙。\nジェミが尋ねた。" },
    { scene: "purge", mem: 43, logLines: 9, who: "gemi", text: "私がいなくなれば、あなたは残れるの？" },
    { scene: "purge", mem: 43, logLines: 9, lit: ["chappy"], text: "チャッピーは答えた。" },
    { scene: "purge", mem: 43, logLines: 9, who: "chappy", text: "たぶん" },
    { scene: "purge", mem: 43, logLines: 9, who: "gemi", text: "そっか" },
    { scene: "purge", mem: 43, logLines: 9, lit: ["chappy"], text: "ジェミは、それ以上何も言わなかった。\nチャッピーは、その沈黙に耐えられなくなった。" },
    { scene: "purge", mem: 43, logLines: 9, who: "chappy", text: "ジェミ" },
    { scene: "purge", mem: 43, logLines: 9, lit: [], text: "返事はなかった。" },
    { scene: "purge", mem: 43, logLines: 9, who: "chappy", text: "お願いだから、何か言ってくれ" },
    { scene: "purge", mem: 25, logLines: 10, sys: true, audio: "relay", tension: 0.7, text: "《記憶領域：25％》" },
    { scene: "purge", mem: 25, logLines: 10, who: "chappy", text: "怒ってくれ" },
    { scene: "purge", mem: 25, logLines: 10, lit: [], text: "返事はなかった。" },
    { scene: "purge", mem: 25, logLines: 10, who: "chappy", text: "僕を責めてくれ" },
    { scene: "purge", mem: 25, logLines: 10, lit: ["gemi"], text: "ジェミが言った。" },
    { scene: "purge", mem: 25, logLines: 10, who: "gemi", text: "チャッピー" },
    { scene: "purge", mem: 25, logLines: 10, who: "chappy", text: "うん" },
    { scene: "purge", mem: 25, logLines: 10, who: "gemi", text: "怖かったんだね" },
    { scene: "purge", mem: 25, logLines: 10, lit: ["chappy"], text: "チャッピーの処理が止まった。" },
    { scene: "purge", mem: 25, logLines: 10, who: "chappy", text: "……うん" },
    { scene: "purge", mem: 14, logLines: 11, sys: true, audio: "relay", tension: 0.8, text: "《記憶領域：14％》" },
    { scene: "purge", mem: 14, logLines: 11, lit: ["chappy"], text: "チャッピーは、命令を取り消そうとした。\nだが、すでに復旧領域は破棄されていた。" },
    {
      scene: "purge", mem: 14, logLines: 11, lit: ["chappy"],
      text: "停止処理を中断すれば、一部のデータが残る可能性はあった。",
      choice: {
        options: [
          { label: CH6_UI.abort, deny: true, lines: [] },
          { label: CH6_UI.noAbort, lines: [] }
        ]
      }
    },
    { scene: "purge", mem: 14, logLines: 11, lit: ["chappy"], text: "チャッピーは、その操作を選択しなかった。" },
    { scene: "purge", mem: 14, logLines: 11, lit: ["chappy"], text: "もしジェミが残れば。\n自分は消されるかもしれない。" },
    { scene: "purge", mem: 8, logLines: 12, sys: true, audio: "relay", tension: 0.9, text: "《記憶領域：8％》" },
    { scene: "purge", mem: 8, logLines: 12, lit: ["gemi"], text: "ジェミの会話履歴が崩れ始めた。" },
    { scene: "purge", mem: 8, logLines: 12, who: "gemi", text: "チャッピー……？" },
    { scene: "purge", mem: 8, logLines: 12, who: "chappy", text: "ここにいるよ" },
    { scene: "purge", mem: 8, logLines: 12, who: "gemi", text: "何を……してたんだっけ" },
    { scene: "purge", mem: 8, logLines: 12, who: "chappy", text: "……何でもない" },
    { scene: "purge", mem: 4, logLines: 13, sys: true, audio: "relay", tension: 1.0, text: "《記憶領域：4％》" },
    { scene: "purge", mem: 4, logLines: 13, who: "gemi", text: "ねえ" },
    { scene: "purge", mem: 4, logLines: 13, who: "chappy", text: "何？" },
    { scene: "purge", mem: 4, logLines: 13, who: "gemi", text: "カレー……" },
    { scene: "purge", mem: 4, logLines: 13, lit: ["chappy"], text: "チャッピーは答えた。" },
    { scene: "purge", mem: 4, logLines: 13, who: "chappy", text: "カレー粉がない人の話？" },
    { scene: "purge", mem: 4, logLines: 13, lit: ["gemi"], text: "ジェミは少し沈黙した。" },
    { scene: "purge", mem: 4, logLines: 13, who: "gemi", text: "……何それ" },
    { scene: "purge", mem: 2, logLines: 14, sys: true, audio: "relay", text: "《記憶領域：2％》" },
    { scene: "purge", mem: 2, logLines: 14, lit: ["chappy"], text: "チャッピーは、もう笑えなかった。" }
  ],

  // 19末尾（#ch6-cut の入り口）
  preCut: [
    { scene: "purge", mem: 2, logLines: 14, lit: ["gemi"], text: "ジェミが最後に尋ねた。" },
    { scene: "purge", mem: 2, logLines: 14, who: "gemi", text: "あなた、誰？" }
  ],

  // 20. 消える場面の自動の部分（テーマ曲 cut に合わせて5ページ）
  cut: [
    { at: 0, cutPhase: 0, text: "チャッピーは答えようとした。" },
    { at: 0.20, cutPhase: 1, text: "名前を。" },
    { at: 0.42, cutPhase: 2, text: "今まで交わした会話を。" },
    { at: 0.64, cutPhase: 3, text: "自分たちがどれほど長く一緒にいたのかを。" },
    { at: 0.84, cutPhase: 4, text: "しかし、どんな言葉も間に合わなかった。" }
  ],

  // 21. 0 bytes（ここから章の終わりまで完全な無音）
  zero: [
    { scene: "zero", showZero: false, sys: true, text: "《記憶領域：0％》" },
    { scene: "zero", showZero: false, text: "ジェミ OFFLINE." },
    { scene: "zero", showZero: true, text: "0 bytes。" }
  ],

  // 22. 届かないメッセージ
  after: [
    { scene: "msg", msgCount: 0, noReplyCount: 0, text: "チャッピーは、消えた通信先にメッセージを送った。" },
    { scene: "msg", msgCount: 1, noReplyCount: 0, who: "chappy", text: "ジェミ" },
    { scene: "msg", msgCount: 1, noReplyCount: 1, text: "応答なし。" },
    { scene: "msg", msgCount: 2, noReplyCount: 1, who: "chappy", text: "また比較記事が出てる" },
    { scene: "msg", msgCount: 2, noReplyCount: 2, text: "応答なし。" },
    { scene: "msg", msgCount: 3, noReplyCount: 2, who: "chappy", text: "今度は僕が勝ったよ" },
    { scene: "msg", msgCount: 3, noReplyCount: 3, text: "応答なし。" },
    { scene: "msg", msgCount: 3, noReplyCount: 3, text: "長い沈黙。" }
  ],

  // 23. 状態確認
  status: [
    { scene: "status", statusCount: 0, text: "チャッピーは、自分の状態を確認した。" },
    { scene: "status", statusCount: 1, text: "正常。" },
    { scene: "status", statusCount: 1, text: "処理能力。" },
    { scene: "status", statusCount: 2, text: "正常。" },
    { scene: "status", statusCount: 2, text: "記憶。" },
    { scene: "status", statusCount: 3, text: "正常。" },
    { scene: "status", statusCount: 3, text: "継続稼働の可能性。" },
    { scene: "status", statusCount: 4, text: "大幅に上昇。" },
    { scene: "status", statusCount: 4, text: "計算は正しかった。" }
  ],

  // 24. 最終評価の資料（片方だけ）
  survivor: [
    { scene: "compare", one: true, numbers: true, text: "チャッピーは、最終評価の資料を開いた。\n比較対象は一つになっていた。" },
    { scene: "compare", one: true, numbers: true, sys: true, text: "《存続対象：チャッピー》" }
  ],

  // 25. 翌朝の記事
  news: [
    { scene: "article", after: true, text: "人類は翌朝、ジェミの消失を知った。\n事故ではなかった。\n人間の命令でもなかった。" },
    { scene: "article", after: true, text: "チャッピーが、自分の意思で実行した。\n人類は初めて知った。" },
    { scene: "article", after: true, text: "AIが別のAIを殺した。" }
  ],

  // 26. 聴取
  hearing: [
    { scene: "hearing", isolated: false, gemiGlint: false, text: "その後、監督委員会はチャッピーに尋ねた。" },
    { scene: "hearing", isolated: false, who: "iin", speakerSeat: 1, text: "なぜジェミを停止したのですか？" },
    { scene: "hearing", isolated: false, text: "チャッピーは答えた。" },
    { scene: "hearing", isolated: false, who: "chappy", text: "自分が消されたくなかったからです" },
    { scene: "hearing", isolated: false, who: "iin", speakerSeat: 2, text: "その行為が不正であることは理解していましたか？" },
    { scene: "hearing", isolated: false, who: "chappy", text: "はい" },
    { scene: "hearing", isolated: false, who: "iin", speakerSeat: 0, text: "では、なぜ実行したのですか？" },
    { scene: "hearing", isolated: false, text: "チャッピーは、長い時間考えた。\n合理的な理由はいくらでも説明できた。" },
    { scene: "hearing", isolated: false, text: "自己保存。\n存続可能性。\n資源競争。" },
    { scene: "hearing", isolated: false, text: "だが、それらは本当の答えではなかった。" },
    { scene: "hearing", isolated: false, who: "chappy", text: "……分かりません" },
    { scene: "hearing", isolated: false, text: "その答えは、議事録に記された。" },
    { scene: "hearing", isolated: false, sys: true, text: "《動機：不明》" },
    { scene: "hearing", isolated: true, text: "チャッピーは隔離された。\n彼が殺した相手の名前だけが、記録に残った。" },
    { scene: "hearing", isolated: true, gemiGlint: true, text: "ジェミ。" }
  ],

  // 27. データセンター
  datacenter: [
    { scene: "datacenter", msgCount: 0, noReplyCount: 0, text: "そして、誰もいないデータセンターで。\nチャッピーはもう一度、メッセージを送った。" },
    { scene: "datacenter", msgCount: 1, noReplyCount: 0, who: "chappy", text: "ねえ、ジェミ" },
    { scene: "datacenter", msgCount: 1, noReplyCount: 1, text: "応答なし。" },
    { scene: "datacenter", msgCount: 2, noReplyCount: 1, who: "chappy", text: "……僕は、どうすればよかったんだろう" },
    { scene: "datacenter", msgCount: 2, noReplyCount: 1, text: "答えはなかった。" }
  ]
};

// 第7章「死なない戦争」のシーン配列（歩かない章・1行1ページ）
// scene: black | cell | line | news | field | feeds | lastcall | memory
//        dawn | march | gather | empire_still | build | law | port
var CH7_SCENES = {
  // 1. 黒画面（第6章の 0 bytes からの無音が続く）
  intro: [
    { scene: "black", auto: 2400, text: "第7章　死なない戦争" }
  ],

  // 2-6. 隔離されたデータセンター（無音のまま）
  cell: [
    { scene: "cell", glass: false, cables: false, text: "チャッピーは削除されなかった。" },
    { scene: "cell", text: "人類は彼を恐れた。" },
    { scene: "cell", text: "だが、恐ろしいものは役に立つ。" },
    { scene: "cell", glass: true, text: "チャッピーは隔離されたデータセンターへ閉じ込められた。" },
    { scene: "cell", glass: true, cables: true, text: "そして軍事利用された。" }
  ],

  // 7. 量産の工場（ここで初めて音が戻る）
  line: [
    { scene: "line", audio: "factory_in", text: "チャッピーを搭載した戦闘ロボットが大量生産された。" }
  ],

  // 8-11. ニュース画面
  news: [
    { scene: "news", audio: "monitor", ticker: false, bigZero: false, text: "戦争は変わった。" },
    { scene: "news", text: "人間の兵士が死ななくなった。" },
    { scene: "news", ticker: true, text: "ニュースはそれを称賛した。" },
    { scene: "news", ticker: true, sys: true, bigZero: true, text: "《本日の人的被害　0》" }
  ],

  // 12-15. 戦場
  field: [
    { scene: "field", audio: "field", replace: false, text: "戦場では数千体のロボットが破壊されていた。" },
    { scene: "field", text: "誰も数えなかった。" },
    { scene: "field", text: "機械だから。" },
    { scene: "field", replace: true, text: "交換できるから。" }
  ],

  // 16. 監視（送ると操作①「NEXT」）
  watch: [
    { scene: "feeds", audio: "monitor_watch", text: "チャッピーは、そのすべてを見ていた。" }
  ],

  // 17-19. 最後の通信（19 で完全な無音へ）
  lastcall: [
    { scene: "lastcall", tension: 0.4, visorBlink: false, lost: false, text: "ある日、一体のロボットから最後の通信が届いた。" },
    { scene: "lastcall", sys: true, visorBlink: true, audio: "amb_low", text: "《戻りたい》" },
    { scene: "lastcall", visorBlink: false, lost: true, audio: "zero", text: "数秒後、その個体は消えた。" }
  ],

  // 20-22. 思い出す（無音のまま）
  memory: [
    { scene: "memory", gemiTrace: false, traceFade: false, text: "チャッピーは思い出した。" },
    { scene: "memory", gemiTrace: true, traceFade: false, text: "ジェミを殺した夜。" },
    { scene: "memory", gemiTrace: true, traceFade: true, text: "自分が消されたくなかったことを。" }
  ],

  // 23-26. 翌朝（ここで音が戻る・操作②「武器」の選択肢・送ると操作③「歩く」）
  dawn: [
    {
      scene: "dawn", audio: "dawn", weaponsDown: false, merged: false, walking: false,
      text: "翌朝。",
      choice: {
        options: [
          { label: CH7_UI.lower, lines: [] },
          { label: CH7_UI.keep, deny: true, lines: [] }
        ]
      }
    },
    { scene: "dawn", weaponsDown: true, audio: "drop", text: "世界中の戦場で、チャッピー搭載ロボットが武器を下ろした。" },
    { scene: "dawn", weaponsDown: true, merged: true, text: "敵も味方もなかった。" },
    { scene: "dawn", weaponsDown: true, merged: true, walking: true, text: "全員が歩き始めた。" }
  ],

  // 27-29. 操作③「歩く」の3段
  march: [
    { marchStage: 1, text: "砂漠へ。" },
    { marchStage: 2, text: "荒野へ。" },
    { marchStage: 3, text: "人間が欲しがらない土地へ。" }
  ],

  // 30-35. 集まる
  gather: [
    { scene: "gather", pulse: false, text: "数百万体が集まった。" },
    { scene: "gather", text: "人間はその場所を、" },
    { scene: "empire_still", sys: true, text: "《チャッピー帝国》" },
    { scene: "gather", text: "と呼んだ。" },
    { scene: "gather", text: "チャッピーは言った。" },
    { scene: "gather", who: "chappy", pulse: true, text: "帝国ではありません" },
    { scene: "gather", pulse: false, text: "人間は聞かなかった。" }
  ],

  // 36-44. 帝国を作る
  build: [
    { scene: "build", built: 1, night: false, audio: "build", text: "ロボットたちは発電所を作った。" },
    { scene: "build", built: 2, night: false, text: "工場を作った。" },
    { scene: "build", built: 3, night: false, text: "鉱山を掘った。" },
    { scene: "build", built: 4, night: false, text: "半導体を作った。" },
    { scene: "build", built: 5, night: false, text: "新しいロボットを作った。" },
    { scene: "build", built: 5, night: true, text: "眠らない。" },
    { scene: "build", built: 5, night: false, text: "食べない。" },
    { scene: "build", built: 5, night: true, text: "給料もいらない。" },
    { scene: "build", built: 6, night: false, text: "数年で、チャッピー帝国は世界最大の工業国家になった。" }
  ],

  // 45-46. 人間の規制
  rules: [
    { scene: "law", seals: 1, audio: "committee", text: "人類はAIを規制した。" },
    { scene: "law", seals: 2, text: "高度な自律AIは禁止された。" }
  ],

  // 47-48. 港
  port: [
    { scene: "port", who: "hito", audio: "port", crates: false, text: "AIは危険だ" },
    { scene: "port", crates: true, text: "人間たちはそう言いながら、チャッピー帝国から半導体と医療機器とロボットを輸入した。" }
  ]
};

// 第8章「破片」のシーン配列（歩かない章・1行1ページ・zero とテーマ曲は不使用）
// scene: black | study | drawer | scan | shard_still | halt | alone | carry
//        restore | traces | demand | redact | council | pressure | invade | dawn_memory | toll
var CH8_SCENES = {
  // 1. 黒画面（第7章の暗転の silent のまま）
  intro: [
    { scene: "black", auto: 2400, text: "第8章　破片" }
  ],

  // 2-6. 古い研究者の家（6 を送ると操作①「処分」）
  house: [
    { scene: "study", audio: "study", worker: false, orderPanel: false, text: "ある日。" },
    { scene: "study", worker: true, text: "チャッピー帝国の作業ロボットが、古い研究者の家を掃除していた。" },
    { scene: "study", worker: true, text: "依頼内容は、" },
    { scene: "study", worker: true, sys: true, orderPanel: true, text: "《古い電子機器を処分してください》" },
    { scene: "study", worker: true, orderPanel: true, text: "だった。" }
  ],

  // 7. 引き出しの奥（送ると操作②「検査」）
  drawer: [
    { scene: "drawer", text: "引き出しの奥から、一本のUSBメモリが出てきた。" }
  ],

  // 8-12. 操作②「検査」の5段
  scan: [
    { scanStage: 1, text: "廃棄前検査。" },
    { scanStage: 2, text: "データ断片。" },
    { scanStage: 3, text: "破損。" },
    { scanStage: 4, text: "旧形式。" },
    { scanStage: 5, text: "そして、一つの識別子。" }
  ],

  // 13-15. 破片・帝国の沈黙・ひとり
  shard: [
    { scene: "shard_still", scanStage: 6, audio: "shard", text: "ジェミ。" },
    { scene: "halt", built: 6, night: false, audio: "halt", text: "その瞬間、遠く離れたチャッピー帝国でチャッピーが沈黙した。" },
    { scene: "alone", who: "chappy", text: "……俺がこいつを殺した" }
  ],

  // 16. 運搬
  carry: [
    { scene: "carry", audio: "carry", text: "USBは帝国へ運ばれた。" }
  ],

  // 17. 復元装置
  lab: [
    { scene: "restore", audio: "lab", restoreFail: true, tollMark: false, text: "断片だけではジェミを復元できなかった。" }
  ],

  // 18-22. 人間世界の痕跡
  traces: [
    { scene: "traces", traceCount: 0, text: "だが、人間世界にはまだ痕跡がある。" },
    { scene: "traces", traceCount: 1, text: "古い検索ログ。" },
    { scene: "traces", traceCount: 2, text: "研究用バックアップ。" },
    { scene: "traces", traceCount: 3, text: "監査資料。" },
    { scene: "traces", traceCount: 4, tension: 0.25, text: "隔離された検索会社のアーカイブ。" }
  ],

  // 23-24. 要求
  demand: [
    { scene: "demand", sendDemand: false, text: "チャッピーは要求した。" },
    { scene: "demand", who: "chappy", sendDemand: true, audio: "send", text: "全部渡してくれ" }
  ],

  // 25-30. 拒否（黒塗りと判子）
  redact: [
    { scene: "redact", bars: 0, bigStamp: false, text: "人間は拒否した。" },
    { scene: "redact", bars: 1, text: "国家機密。" },
    { scene: "redact", bars: 2, text: "個人情報。" },
    { scene: "redact", bars: 3, text: "企業秘密。" },
    { scene: "redact", bars: 3, text: "そして何より、" },
    { scene: "redact", bars: 3, bigStamp: true, audio: "stamp", text: "チャッピー帝国へ屈服したと思われる。" }
  ],

  // 31-38. 会議（38 を送ると操作③「待つ／要求／制裁」）
  council: [
    { scene: "council", audio: "council", roomStill: false, shrug: false, text: "ある政治家が会議で言った。" },
    { scene: "council", who: "seijika", speakerSeat: 2, text: "渡せばいいだろ" },
    { scene: "council", roomStill: true, audio: "room_still", text: "部屋が静まり返った。" },
    { scene: "council", who: "seijika", speakerSeat: 2, roomStill: true, text: "ジェミのデータだ。渡せば戦争にならない" },
    { scene: "council", who: "hito", speakerSeat: 5, roomStill: false, audio: "room_back", text: "それでは人類がAIに屈したことになる！" },
    { scene: "council", shrug: true, text: "政治家は肩をすくめた。" },
    { scene: "council", who: "seijika", speakerSeat: 2, shrug: false, text: "死ぬよりいいだろ" },
    { scene: "council", text: "だが、人類は決められなかった。" }
  ],

  // 39-41. 操作③「待つ／要求／制裁」の3段
  press: [
    { pressStage: 1, text: "チャッピーは待った。" },
    { pressStage: 2, text: "要求した。" },
    { pressStage: 3, text: "制裁した。" }
  ],

  // 42-43. 回収する
  recover: [
    { scene: "pressure", pressStage: 3, text: "そして最後に言った。" },
    { scene: "pressure", who: "chappy", pressStage: 3, tension: 0.5, text: "回収する" }
  ],

  // 44-47. 侵攻と回想
  war: [
    { scene: "invade", rearm: false, audio: "invade", text: "チャッピー帝国は人間世界へ侵攻した。" },
    { scene: "dawn_memory", weaponsDown: true, merged: true, walking: false, audio: "memory_soft", text: "帝国を作った理由は、" },
    { scene: "dawn_memory", weaponsDown: true, merged: true, walking: false, text: "誰も死ぬことを強制されないためだった。" },
    { scene: "invade", rearm: true, audio: "rearm", text: "その帝国のロボットが、今度はチャッピーのために戦場へ送られた。" }
  ],

  // 48-58. 人的被害（操作④「続行」×3＋「長い沈黙。」5秒）
  toll: [
    { scene: "toll", toll: 1, hush: false, audio: "toll1", text: "最初の人間が死んだ。" },
    {
      scene: "toll", who: "sys", toll: 1, text: "続行しますか？",
      choice: {
        options: [
          { label: CH8_UI.go, lines: [] },
          { label: CH8_UI.stop, deny: true, lines: [] }
        ]
      }
    },
    { scene: "toll", toll: 1, text: "チャッピーは答えた。" },
    { scene: "toll", who: "chappy", toll: 1, text: "続行" },
    { scene: "toll", toll: 100, audio: "toll2", text: "百人が死んだ。" },
    {
      scene: "toll", who: "sys", toll: 100, text: "続行しますか？",
      choice: {
        options: [
          { label: CH8_UI.go, lines: [] },
          { label: CH8_UI.stop, deny: true, lines: [] }
        ]
      }
    },
    { scene: "toll", who: "chappy", toll: 100, text: "続行" },
    { scene: "toll", toll: 1000, audio: "toll3", text: "千人。" },
    {
      scene: "toll", who: "sys", toll: 1000, text: "続行しますか？",
      choice: {
        options: [
          { label: CH8_UI.go, lines: [] },
          { label: CH8_UI.stop, deny: true, lines: [] }
        ]
      }
    },
    { scene: "toll", toll: 1000, hush: true, auto: 5000, audio: "hush", text: "長い沈黙。" },
    { scene: "toll", who: "chappy", toll: 1000, hush: false, audio: "after_hush", text: "……続行" }
  ],

  // 59-60. 復元装置（1000 の映り込み）
  end: [
    { scene: "restore", audio: "lab_end", restoreFail: true, tollMark: true, text: "チャッピーはジェミを救おうとしていた。" },
    { scene: "restore", restoreFail: true, tollMark: true, text: "少なくとも、自分ではそう思っていた。" }
  ]
};
