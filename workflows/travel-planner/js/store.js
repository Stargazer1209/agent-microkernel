/**
 * Local-First Reactive State Management Engine
 * Implements WorkspaceState container with localStorage auto-persistence,
 * event subscription bus, and mutation APIs.
 */

export const STORAGE_KEY = 'map_travel_planner_state_v1';
export const LEGACY_STORAGE_KEY = 'map_travel_planner_state';

/**
 * Standard factory reference dataset for Xi'an 5-Day Independent Travel
 * Extracted from production reference prototype (xian_travel_map.html).
 */
export const REFERENCE_WORKSPACE = {
  version: "1.0.0",
  meta: {
    title: "西安5天4晚旅行地理图志",
    subtitle: "全单元顺序连线 · 门票预约详析版",
    updatedAt: new Date().toISOString(),
    activeUnitId: "ALL",
    activeTileLayer: "amap" // 'amap' | 'osm'
  },
  settings: {
    amapApiKey: "",
    routingMode: "direct",
    defaultTileLayer: "amap"
  },
  basecamp: {
    id: "hotel",
    name: "云和夜泊酒店 (西安钟鼓楼南门店)",
    badge: "🏨 住宿基准点",
    badgeColor: "bg-sky-500/20 text-sky-300 border border-sky-500/40",
    lat: 34.2442,
    lng: 108.9565,
    address: "碑林区文艺北路190号",
    distance: "中心原点 0km",
    ticket: "住宿设施",
    reservation: "已确认入住",
    senior: "配套电梯/长辈友好",
    desc: "地址：碑林区文艺北路190号。位于城墙东南角外侧生活区，紧邻地铁2/4号线与环城公园，去文昌门、南门步行可达，去小寨、大雁塔地铁直达。",
    evening: "周边老陕小馆众多，晚饭后在城墙环城公园散步极佳。",
    tips: "长辈友好型酒店，安静舒适，下午茶与夜宵服务周到。",
    icon: "🏨",
    color: "#0284c7",
    walkRadiusMeters: 1500
  },
  units: {
    E: {
      id: "E",
      name: "抵陕初体验：家门口书院门 ➔ 南门迎宾",
      badge: "🚩 单元 E (第1天傍晚)",
      badgeColor: "bg-purple-500/20 text-purple-300 border border-purple-500/30",
      meta: "第1天下午 · 全程步行 · 【全部免费免预约】",
      desc: "抵店安顿后，步行进文昌门，漫步书院门古街挑选折扇字画，再到南门城脚吃迎宾陕菜，散步回酒店。",
      color: "#a855f7",
      style: {
        weight: 5,
        dashArray: "4 4",
        opacity: 0.9
      },
      poiIds: ["wenchang_gate", "shuyuanmen", "south_gate_e"],
      ticketInfo: [
        "• 文昌门 / 书院门：开放式历史街区，【完全免费，无需预约】",
        "• 永宁门城脚下：城外环城公园及街区，【完全免费，无需门票】（此单元不登城）",
        "• 餐饮消费：醉长安或老字号陕菜，丰俭由人"
      ],
      sequence: [
        "① 云和夜泊酒店 (出发，步行几百米)",
        "② 文昌门 (跨入明城墙内)",
        "③ 书院门古文化街 (慢逛青石板老街、挑选折扇字画)",
        "④ 永宁门 (南门城脚下吃地道迎宾陕菜)",
        "⑤ 返回云和夜泊酒店 (步行几分钟回房休息)"
      ],
      evening: "第一天舟车劳顿，纯家门口慢步，吃完热乎陕菜尽早回酒店泡脚休息。",
      tips: "全程无需掏一分钱门票，也不用出示预约码，随时抬脚就逛。"
    },
    A: {
      id: "A",
      name: "大秦探秘：秦始皇陵（兵马俑 ➔ 丽山园）",
      badge: "🚩 单元 A (整天)",
      badgeColor: "bg-amber-500/20 text-amber-300 border border-amber-500/30",
      meta: "远郊临潼 · 【已预约购票成功 ✅】",
      desc: "一票通玩兵马俑一二三号坑与丽山园铜车马新馆，两园间乘免费摆渡车连接。",
      color: "#f59e0b",
      style: {
        weight: 4,
        dashArray: "8 4",
        opacity: 0.85
      },
      poiIds: ["bingmayong", "lishanyuan"],
      ticketInfo: [
        "• 兵马俑 + 丽山园：120元/人 【已完成预约购票 ✅】",
        "• 丽山园电瓶车：15元/人 (现场自愿购买，强烈推荐为长辈购买，少走5公里)",
        "• 官方讲解：现场或正规平台约穿工装讲解员，严防低价野导"
      ],
      sequence: [
        "① 云和夜泊酒店 (早晨专车出发)",
        "② 秦始皇帝陵博物院 (兵马俑一/二/三号坑·官方讲解)",
        "③ 丽山园 (免费摆渡车直达·坐电瓶车看铜车马新馆与封土堆)",
        "④ 返回云和夜泊酒店 (专车直达回酒店休息)"
      ],
      evening: "回酒店（文艺北路）吃便餐、洗热水澡、老妈泡脚休整，补充体力。",
      tips: "刷二代身份证入园，出行带好身份证原件。"
    },
    B: {
      id: "B",
      name: "盛唐文脉：陕历博本馆 ➔ 大雁塔 ➔ 大唐不夜城",
      badge: "🚩 单元 B (整天)",
      badgeColor: "bg-rose-500/20 text-rose-300 border border-rose-500/30",
      meta: "中轴线南向 · 地铁直达 · 【大头已完成预约 ✅】",
      desc: "上午看陕历博国宝；下午大悦城4楼露台观大雁塔全景喝茶；傍晚顺路漫步大唐不夜城欣赏盛唐华灯。",
      color: "#f43f5e",
      style: {
        weight: 5,
        dashArray: "6 3",
        opacity: 0.9
      },
      poiIds: ["sx_museum", "dayanta", "buyecheng"],
      ticketInfo: [
        "• 陕西历史博物馆本馆：免费 【已完成卡点抢票预约 ✅】",
        "• 大慈恩寺(大雁塔寺内)：40元/人 (65周岁以上老人凭身份证免票；票源充足免抢票；如仅在大悦城4楼露台看全景则0元)",
        "• 大唐不夜城：开放式盛唐步行街区，【完全免费，免预约】"
      ],
      sequence: [
        "① 云和夜泊酒店 (地铁2号线至小寨站)",
        "② 陕西历史博物馆本馆 (华夏国宝殿堂·观赏精美唐代文物)",
        "③ 大雁塔 & 大慈恩寺 (大悦城4楼露台观塔全景茶歇)",
        "④ 大唐不夜城 (傍晚华灯初上，漫步感受大唐盛世)",
        "⑤ 返回云和夜泊酒店 (地铁4号线大雁塔直达李家村站，仅10分钟)"
      ],
      evening: "顺路夜游大唐不夜城，游毕乘坐地铁4号线直达李家村/和平门站（仅4站，10分钟）轻松回酒店。",
      tips: "大雁塔登塔要爬很陡木梯且另收25元，不建议长辈登塔，在寺院散步或大悦城露台看塔最轻松。"
    },
    C: {
      id: "C",
      name: "西北城垣大穿越：广仁寺起 ➔ 西南城角 ➔ 永宁门",
      badge: "🚩 单元 C (整天)",
      badgeColor: "bg-cyan-500/20 text-cyan-300 border border-cyan-500/30",
      meta: "西北向南大贯通 · 【广仁寺免费 · 城墙票充足随买】",
      desc: "以西北角藏传名刹广仁寺为起点，顺路经洒金桥小吃，西门登城漫步西南城角圆形台、含光门遗址、朱雀门天街，直达南门下城回家！",
      color: "#06b6d4",
      style: {
        weight: 6,
        opacity: 0.95
      },
      poiIds: ["guangren", "food_streets", "west_gate", "sw_corner", "hanguang_gate", "zhuque_gate", "south_gate_c"],
      ticketInfo: [
        "• 广仁寺：【完全免费，无需预约】，开放时间 08:00-17:30 直接入寺",
        "• 洒金桥/大皮院：美食街区，【完全免费，无需门票】",
        "• 西安明城墙：54元/人 (65周岁及以上老人凭身份证免票！微信小程序随时买)",
        "• 含光门遗址博物馆：【凭城墙门票免费进入，无需二次购票】"
      ],
      sequence: [
        "① 广仁寺 (起点！西北一路，西北唯一藏传佛刹红墙金顶祈福)",
        "② 洒金桥 / 大皮院 (顺路向南，吃肉丸糊辣汤、蒸饺、热甑糕)",
        "③ 安定门 (西门·由此登城墙，开启城垣景观漫步)",
        "④ 西南城角 (唐代皇城唯一圆形角台，视野极开阔)",
        "⑤ 含光门 (城墙腹中参观唐代皇城城门遗址博物馆·吹空调小憩)",
        "⑥ 朱雀门 (俯瞰唐朝朱雀天街盛景)",
        "⑦ 永宁门 (南门城楼，迎着落日大红灯笼下城墙)",
        "⑧ 返回云和夜泊酒店 (步行几分钟直接回房休息)"
      ],
      evening: "下城墙后在南门脚下享用晚餐，步行回酒店，老妈随时能躺下休息。",
      tips: "城墙门票当天在小程序现买即可，老妈带身份证直接在闸机刷证免票入园，方便快捷。"
    },
    D: {
      id: "D",
      name: "生态休闲：兴庆宫公园湖畔慢散步",
      badge: "🚩 单元 D (大半天)",
      badgeColor: "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30",
      meta: "城市大绿肺 · 【完全免费 · 免预约】",
      desc: "专程前往沉香亭与兴庆湖畔，看垂柳湖水、看本地老人吹拉弹唱打太极，彻底从古建与展柜中解脱，享受纯粹的度假松弛感。",
      color: "#10b981",
      style: {
        weight: 5,
        dashArray: "5 5",
        opacity: 0.9
      },
      poiIds: ["xingqing_park"],
      ticketInfo: [
        "• 兴庆宫公园：【完全免费开放，无需门票，无需预约】",
        "• 开放时间：06:00 - 22:00 (21:30停止入园)",
        "• 园内消费：游船、茶座按需消费，丰俭由人"
      ],
      sequence: [
        "① 云和夜泊酒店 (沿友谊东路打车8分钟即达)",
        "② 兴庆宫公园 (免门票·漫步沉香亭、兴庆湖畔看黑天鹅与垂柳)",
        "③ 返回云和夜泊酒店 (中午回酒店午休，晚上在周边品尝地道老陕陕菜)"
      ],
      evening: "下午充分享受慢节奏午休或采买伴手礼，晚上在文艺路周边享用特色家常菜。",
      tips: "全园地势平坦、大树参天遮阴极好，体能消耗微乎其微，长辈极其喜爱。"
    }
  },
  pois: {
    wenchang_gate: {
      id: "wenchang_gate",
      unitId: "E",
      orderIndex: 1,
      step: "②",
      name: "文昌门 (跨入城垣)",
      badge: "🚪 单元E · 入城口",
      badgeColor: "bg-purple-500/20 text-purple-300 border border-purple-500/30",
      lat: 34.2512,
      lng: 108.9515,
      distance: "距酒店 ~0.8 km",
      ticket: "免费街区",
      reservation: "无需预约，直接通行",
      senior: "平地无障碍",
      desc: "明城墙文昌门，魁星楼所在地，从酒店步行几分钟即由此步入明城墙内街区。",
      evening: "直通书院门古文化街。",
      tips: "平缓路面，散步极佳。",
      icon: "🚪",
      color: "#a855f7"
    },
    shuyuanmen: {
      id: "shuyuanmen",
      unitId: "E",
      orderIndex: 2,
      step: "③",
      name: "书院门古文化街",
      badge: "🏮 单元E · 古文化街",
      badgeColor: "bg-purple-500/20 text-purple-300 border border-purple-500/30",
      lat: 34.2530,
      lng: 108.9470,
      distance: "距酒店 ~1.1 km",
      ticket: "免费街区",
      reservation: "无需预约，直接漫步",
      senior: "青石平路，随时歇脚",
      desc: "关中书院所在地，青石板街两侧满是笔墨纸砚、扇画拓片小摊，墨香浓郁。",
      evening: "漫步挑折扇，顺路溜达至南门迎宾晚餐。",
      tips: "路面平缓，充满老西安文脉烟火。",
      icon: "🏮",
      color: "#9333ea"
    },
    south_gate_e: {
      id: "south_gate_e",
      unitId: "E",
      orderIndex: 3,
      step: "④",
      name: "永宁门城脚 (迎宾晚餐)",
      badge: "🍲 单元E · 迎宾晚餐",
      badgeColor: "bg-purple-500/20 text-purple-300 border border-purple-500/30",
      lat: 34.2512,
      lng: 108.9425,
      distance: "距酒店 ~1.5 km",
      ticket: "免费开放（不登城）",
      reservation: "无需预约",
      senior: "城脚平地观景",
      desc: "南门城墙脚下，品尝地道陕菜（如醉长安），看城墙夜景亮灯，饭后散步回酒店。",
      evening: "第一天尽早回酒店泡脚休息。",
      tips: "不用登城，在城墙下感受雄伟气势即可。",
      icon: "🍲",
      color: "#7e22ce"
    },
    bingmayong: {
      id: "bingmayong",
      unitId: "A",
      orderIndex: 1,
      step: "②",
      name: "秦始皇帝陵博物院 (兵马俑)",
      badge: "🏺 单元A · 兵马俑",
      badgeColor: "bg-amber-500/20 text-amber-300 border border-amber-500/30",
      lat: 34.3842,
      lng: 109.2785,
      distance: "距酒店 ~33.8 km",
      ticket: "门票120元 (两园通用)",
      reservation: "已完成预约购票 ✅",
      senior: "65岁以上免票(需预约凭证)",
      desc: "世界第八大奇迹，一/二/三号坑军阵雄伟。专车直达。",
      evening: "返回文艺北路酒店休息，晚餐吃清淡便餐，泡脚放松。",
      tips: "带身份证原件刷证入园，认准穿工装官方讲解员。",
      icon: "🏺",
      color: "#d97706"
    },
    lishanyuan: {
      id: "lishanyuan",
      unitId: "A",
      orderIndex: 2,
      step: "③",
      name: "丽山园 (铜车马新馆+帝陵)",
      badge: "🐎 单元A · 丽山园",
      badgeColor: "bg-amber-500/20 text-amber-300 border border-amber-500/30",
      lat: 34.3810,
      lng: 109.2530,
      distance: "距兵马俑约 1.5 km (免费摆渡车)",
      ticket: "含在兵马俑门票中",
      reservation: "已包含在兵马俑票内 ✅",
      senior: "电瓶车15元/人推荐购买",
      desc: "秦始皇陵封土堆所在地，铜车马新馆馆藏青铜之冠，环境开阔幽静。",
      evening: "下午乘专车回城。",
      tips: "进门买15元观光电瓶车票，老妈全程轻松。",
      icon: "🐎",
      color: "#b45309"
    },
    sx_museum: {
      id: "sx_museum",
      unitId: "B",
      orderIndex: 1,
      step: "②",
      name: "陕西历史博物馆 (本馆)",
      badge: "🏛️ 单元B · 陕历博",
      badgeColor: "bg-rose-500/20 text-rose-300 border border-rose-500/30",
      lat: 34.2252,
      lng: 108.9540,
      distance: "距酒店 ~3.5 km",
      ticket: "基本陈列免费",
      reservation: "已抢票预约成功 ✅",
      senior: "刷二代身份证入馆",
      desc: "华夏宝库，馆藏170余万件国宝级文物，集中展示周秦汉唐辉煌历史。",
      evening: "游完后与大雁塔、大唐不夜城无缝衔接。",
      tips: "按预约时段前往，携带身份证原件核验。",
      icon: "🏛️",
      color: "#e11d48"
    },
    dayanta: {
      id: "dayanta",
      unitId: "B",
      orderIndex: 2,
      step: "③",
      name: "大雁塔 (大慈恩寺/大悦城露台)",
      badge: "🗼 单元B · 大雁塔",
      badgeColor: "bg-rose-500/20 text-rose-300 border border-rose-500/30",
      lat: 34.2185,
      lng: 108.9642,
      distance: "距酒店 ~4.5 km",
      ticket: "进寺40元 / 登塔另收25元 (露台0元)",
      reservation: "无需抢票，微信/现场随买随进",
      senior: "65周岁以上凭身份证免寺院门票",
      desc: "唐代长安城标志性古建筑。如进大慈恩寺40元（65岁老人免票）；如在大悦城4楼露台观景喝茶则完全免费！",
      evening: "傍晚坐下茶歇，平视大雁塔全景拍照。",
      tips: "登塔楼梯陡峭且无电梯，不建议长辈登塔，露台观景最省体能。",
      icon: "🗼",
      color: "#be123c"
    },
    buyecheng: {
      id: "buyecheng",
      unitId: "B",
      orderIndex: 3,
      step: "④",
      name: "大唐不夜城 (步行主街)",
      badge: "🏮 单元B · 不夜城",
      badgeColor: "bg-rose-500/20 text-rose-300 border border-rose-500/30",
      lat: 34.2050,
      lng: 108.9642,
      distance: "距酒店 ~5.5 km (地铁4号线直达)",
      ticket: "完全免费开放街区",
      reservation: "无需预约，直接前往",
      senior: "路面平坦，多处长椅休息",
      desc: "开放式盛唐文化步行街区，夜间华灯璀璨，沉浸式互动表演密集。",
      evening: "傍晚漫步，直接坐地铁4号线返回李家村站（10分钟）回酒店。",
      tips: "全员免费免票，避开拥挤人群防走散。",
      icon: "🏮",
      color: "#fb7185"
    },
    guangren: {
      id: "guangren",
      unitId: "C",
      orderIndex: 1,
      step: "①",
      name: "广仁寺 (西北唯一藏传佛寺)",
      badge: "🛕 单元C起点 · 广仁寺",
      badgeColor: "bg-cyan-500/20 text-cyan-300 border border-cyan-500/30",
      lat: 34.2755,
      lng: 108.9220,
      distance: "距酒店 ~4.2 km (打车起步价)",
      ticket: "完全免费",
      reservation: "免预约，直接入寺 (08:00-17:30)",
      senior: "平地无台阶，转经祈福",
      desc: "【单元C第一站】清康熙四十四年敕建，西北唯一的藏传佛教寺院。红墙金顶、八宝白塔、转经长廊，肃穆清幽。",
      evening: "由此开启一路向南城垣大贯通。",
      tips: "完全免门票！寺庙不大，平地漫步40分钟转经祈福，体能消耗极低。",
      icon: "🛕",
      color: "#0891b2"
    },
    food_streets: {
      id: "food_streets",
      unitId: "C",
      orderIndex: 2,
      step: "②",
      name: "洒金桥 / 大皮院 (早市美食)",
      badge: "🍲 单元C第2站 · 洒金桥",
      badgeColor: "bg-cyan-500/20 text-cyan-300 border border-cyan-500/30",
      lat: 34.2645,
      lng: 108.9340,
      distance: "距广仁寺 ~1.5 km",
      ticket: "市井老街无门票",
      reservation: "无需预约",
      senior: "品尝热腾早餐小吃",
      desc: "【单元C第二站】由广仁寺顺路向南，吃肉丸糊辣汤、志亮蒸饺、热甑糕与蛋夹馍。",
      evening: "吃饱喝足，向西至西门登城。",
      tips: "避开商业化大街，品尝老巷地道味道。",
      icon: "🍲",
      color: "#06b6d4"
    },
    west_gate: {
      id: "west_gate",
      unitId: "C",
      orderIndex: 3,
      step: "③",
      name: "安定门 (西门 · 登城起点)",
      badge: "🏯 单元C第3站 · 西门",
      badgeColor: "bg-cyan-500/20 text-cyan-300 border border-cyan-500/30",
      lat: 34.2625,
      lng: 108.9190,
      distance: "距洒金桥 ~1.2 km",
      ticket: "城墙门票54元/人",
      reservation: "小程序‘西安城墙’随买随用免抢票",
      senior: "65周岁以上凭身份证免票！",
      desc: "【单元C第三站】由此门登城墙开启城垣漫步。门票54元，65岁以上老人凭身份证原件免票，无需提前卡点抢票，当天随买随用。",
      evening: "由此开启高处落日漫步。",
      tips: "带身份证直接刷证入园，含光门遗址博物馆凭此票免费入内。",
      icon: "🏯",
      color: "#0e7490"
    },
    sw_corner: {
      id: "sw_corner",
      unitId: "C",
      orderIndex: 4,
      step: "④",
      name: "西南城角 (唐皇城圆形角台)",
      badge: "🔄 单元C第4站 · 圆形角台",
      badgeColor: "bg-cyan-500/20 text-cyan-300 border border-cyan-500/30",
      lat: 34.2512,
      lng: 108.9190,
      distance: "城墙西段转角",
      ticket: "包含在城墙门票中",
      reservation: "凭城墙票游览",
      senior: "开阔平台，拍照歇脚",
      desc: "【单元C第四站】全城墙唯一的圆形角台（建在唐皇城圆形地基上），视野极为震撼独特。",
      evening: "稍作歇脚，在此向东顺着南城墙漫步。",
      tips: "辨识度极高，拍照极佳。",
      icon: "🔄",
      color: "#0284c7"
    },
    hanguang_gate: {
      id: "hanguang_gate",
      unitId: "C",
      orderIndex: 5,
      step: "⑤",
      name: "含光门 (遗址博物馆·吹空调小憩)",
      badge: "🏛️ 单元C第5站 · 含光门",
      badgeColor: "bg-cyan-500/20 text-cyan-300 border border-cyan-500/30",
      lat: 34.2512,
      lng: 108.9310,
      distance: "城墙南段中途",
      ticket: "凭城墙票免费进馆",
      reservation: "无需额外预约",
      senior: "室内空调歇脚，有下城马道",
      desc: "【单元C第五站】城墙腹中内藏唐皇城门道遗址博物馆（凭城墙票免费进）。在室内吹空调小憩，看唐代城门过梁。",
      evening: "老妈若累了，此处有马道可随时提前下城打车回酒店！",
      tips: "体能安全阀门，进退自如。",
      icon: "🏛️",
      color: "#0369a1"
    },
    zhuque_gate: {
      id: "zhuque_gate",
      unitId: "C",
      orderIndex: 6,
      step: "⑥",
      name: "朱雀门 (唐长安天街正门)",
      badge: "🚪 单元C第6站 · 朱雀门",
      badgeColor: "bg-cyan-500/20 text-cyan-300 border border-cyan-500/30",
      lat: 34.2512,
      lng: 108.9370,
      distance: "城墙南段",
      ticket: "包含在城墙门票中",
      reservation: "凭城墙票游览",
      senior: "漫步欣赏天街街景",
      desc: "【单元C第六站】俯瞰当年唐代“天街小雨润如酥”的朱雀大街中轴线。",
      evening: "向东走几百米即达终点南门。",
      tips: "视野开阔，古今交汇。",
      icon: "🚪",
      color: "#075985"
    },
    south_gate_c: {
      id: "south_gate_c",
      unitId: "C",
      orderIndex: 7,
      step: "⑦",
      name: "永宁门 (南门城楼 · 下城回家)",
      badge: "🏁 单元C终点 · 南门下城",
      badgeColor: "bg-cyan-500/20 text-cyan-300 border border-cyan-500/30",
      lat: 34.2512,
      lng: 108.9425,
      distance: "距酒店 ~1.5 km",
      ticket: "包含在城墙门票中",
      reservation: "南门出城",
      senior: "顺阶下楼即到家门口",
      desc: "【单元C终点站】迎着南门城楼落日与大红灯笼夜景下城墙，顺路吃晚餐，步行回文艺北路酒店！",
      evening: "圆满完成城西到城南的精彩大贯通，直接回家睡觉。",
      tips: "终点就在家门口，零回头路！",
      icon: "🏁",
      color: "#0c4a6e"
    },
    xingqing_park: {
      id: "xingqing_park",
      unitId: "D",
      orderIndex: 1,
      step: "②",
      name: "兴庆宫公园 (沉香亭 & 兴庆湖)",
      badge: "🌳 单元D · 兴庆宫公园",
      badgeColor: "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30",
      lat: 34.2545,
      lng: 108.9860,
      distance: "距酒店 ~2.5 km (打车8分钟)",
      ticket: "完全免费开放",
      reservation: "免预约，直接入园 (06:00-22:00)",
      senior: "全园平坦，大片绿荫长椅",
      desc: "唐代兴庆宫南内遗址。免门票，城市大绿肺。李白写诗的沉香亭、兴庆湖、垂柳依依、黑天鹅。",
      evening: "彻底跳出古建展柜思维，在湖畔慢散步吸氧，看本地老人吹拉弹唱，中午回酒店午休。",
      tips: "全园地势平坦、大树参天遮阴极好，体能消耗微乎其微，长辈极其喜爱。",
      icon: "🌳",
      color: "#10b981"
    }
  }
};

// Map numbers 1..20 to circled Unicode numbers ①..⑳
export const CIRCLED_NUMBERS = [
  "", "①", "②", "③", "④", "⑤", "⑥", "⑦", "⑧", "⑨", "⑩",
  "⑪", "⑫", "⑬", "⑭", "⑮", "⑯", "⑰", "⑱", "⑲", "⑳"
];

export function getCircledNumber(index) {
  if (index >= 1 && index < CIRCLED_NUMBERS.length) {
    return CIRCLED_NUMBERS[index];
  }
  return `(${index})`;
}

/**
 * Deep clone utility
 */
function cloneState(obj) {
  return JSON.parse(JSON.stringify(obj));
}

// Global in-memory reactive state
let currentState = null;
const listeners = new Set();

/**
 * Load state from localStorage or initialize with factory reference
 */
function loadInitialState() {
  if (typeof window === 'undefined' || !window.localStorage) {
    return cloneState(REFERENCE_WORKSPACE);
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY) || window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.version && parsed.units && parsed.pois) {
        // Sync Gaode Web Service key from localStorage if present
        const savedAmapKey = window.localStorage.getItem('amap_web_service_key');
        if (savedAmapKey && parsed.settings) {
          parsed.settings.amapApiKey = savedAmapKey;
        }
        return parsed;
      }
    }
  } catch (err) {
    console.warn('[Store] Failed to parse localStorage state, resetting to reference:', err);
  }
  return cloneState(REFERENCE_WORKSPACE);
}

/**
 * Persist current state to localStorage under primary and legacy keys
 */
export function saveToLocalStorage() {
  if (typeof window !== 'undefined' && window.localStorage && currentState) {
    try {
      if (!currentState.meta || typeof currentState.meta !== 'object') {
        currentState.meta = {
          title: "旅行规划工作区",
          activeUnitId: "ALL",
          activeTileLayer: "amap",
          updatedAt: new Date().toISOString()
        };
      }
      currentState.meta.updatedAt = new Date().toISOString();
      const serialized = JSON.stringify(currentState);
      window.localStorage.setItem(STORAGE_KEY, serialized);
      window.localStorage.setItem(LEGACY_STORAGE_KEY, serialized);
    } catch (err) {
      console.error('[Store] LocalStorage persist failed:', err);
    }
  }
}

/**
 * Persist current state to localStorage
 */
function persistState() {
  saveToLocalStorage();
}

/**
 * Notify all subscribers of state mutation
 */
function notifyListeners() {
  const immutableSnapshot = cloneState(currentState);
  listeners.forEach(fn => {
    try {
      fn(immutableSnapshot);
    } catch (err) {
      console.error('[Store] Listener error:', err);
    }
  });
}

// Initial hydration
currentState = loadInitialState();

// ==========================================
// Public Interface Contracts (PROJECT.md)
// ==========================================

/**
 * Get current immutable snapshot of the entire workspace state
 * @returns {typeof REFERENCE_WORKSPACE}
 */
export function getWorkspace() {
  return cloneState(currentState);
}

/**
 * Get the currently active TravelUnit, or a synthesized unit if 'ALL' is selected
 * @returns {object}
 */
export function getActiveUnit() {
  const activeId = currentState.meta.activeUnitId;
  if (activeId === 'ALL') {
    return {
      id: "ALL",
      name: "西安5天4晚空间布局与票务核验总览",
      badge: "🌟 全程总览",
      badgeColor: "bg-sky-500/20 text-sky-300 border border-sky-500/30",
      meta: "5大空间单元 · 票务焦虑已彻底清零",
      desc: "已核实全行程所有地点：除已购票的兵马俑与陕历博外，其余地点绝大部分【完全免费免预约】；需购票的大慈恩寺与城墙票量充足免抢票，且65岁以上老人凭身份证均享免票！",
      color: "#0284c7",
      ticketInfo: [
        "• 单元 A (兵马俑+丽山园)：120元 【已完成预约购票 ✅】",
        "• 单元 B (陕历博本馆)：免费 【已完成预约抢票 ✅】",
        "• 单元 B (大慈恩寺)：40元 (65岁老人免票，现场或微信随时买，无需抢票)",
        "• 单元 B (大唐不夜城)：完全免费，免预约",
        "• 单元 C (广仁寺)：完全免费，免预约直接进",
        "• 单元 C (洒金桥早市)：街道无门票，免预约",
        "• 单元 C (西安明城墙)：54元 (65岁老人免票，含光门博物馆凭票免费)",
        "• 单元 D (兴庆宫公园)：完全免费，免预约",
        "• 单元 E (书院门/文昌门)：街道无门票，免预约"
      ],
      sequence: [
        "各单元独立闭环，所有地点均已按游览顺序首尾连线，告别绕路与折返。"
      ],
      evening: "晚间活动严格执行‘在酒店附近简单吃食散步或顺路夜游’，绝不跨城折腾长辈。",
      tips: "出行时务必为长辈带上二代身份证原件，城墙与大慈恩寺凭证直接享受免票政策。"
    };
  }
  return currentState.units[activeId] ? cloneState(currentState.units[activeId]) : null;
}

/**
 * Set the currently active travel unit ('ALL' or unit id e.g. 'A', 'B', 'C', 'D', 'E')
 * @param {string} unitId
 */
export function setActiveUnit(unitId) {
  if (unitId === 'ALL' || (currentState.units && typeof currentState.units === 'object' && currentState.units[unitId])) {
    if (!currentState.meta || typeof currentState.meta !== 'object') {
      currentState.meta = {
        title: "旅行规划工作区",
        activeUnitId: "ALL",
        activeTileLayer: "amap",
        updatedAt: new Date().toISOString()
      };
    }
    currentState.meta.activeUnitId = unitId;
    persistState();
    notifyListeners();
  }
}

/**
 * Set active map tile layer ('amap' | 'osm')
 * @param {'amap' | 'osm'} layerType
 */
export function setActiveTileLayer(layerType) {
  if (layerType === 'amap' || layerType === 'osm') {
    if (!currentState.meta || typeof currentState.meta !== 'object') {
      currentState.meta = {
        title: "旅行规划工作区",
        activeUnitId: "ALL",
        activeTileLayer: "amap",
        updatedAt: new Date().toISOString()
      };
    }
    currentState.meta.activeTileLayer = layerType;
    persistState();
    notifyListeners();
  }
}

/**
 * Add a new POI to a specific travel unit
 * @param {string} unitId
 * @param {object} poiData
 * @returns {string} newly created poiId
 */
export function addPoi(unitId, poiData) {
  if (!currentState.units[unitId]) {
    throw new Error(`Unit ${unitId} does not exist`);
  }
  const poiId = poiData.id || `poi_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const unit = currentState.units[unitId];
  const orderIndex = unit.poiIds.length + 1;
  const step = getCircledNumber(orderIndex + 1); // +1 because basecamp is typically step ①

  const newPoi = {
    id: poiId,
    unitId: unitId,
    orderIndex: orderIndex,
    step: step,
    name: poiData.name || "新设旅行点位",
    badge: poiData.badge || `📍 ${unit.badge.slice(0, 4)} · 点位`,
    badgeColor: poiData.badgeColor || unit.badgeColor,
    lat: Number(poiData.lat),
    lng: Number(poiData.lng),
    distance: poiData.distance || "待计算",
    ticket: poiData.ticket || "免费免预约",
    reservation: poiData.reservation || "无需预约",
    senior: poiData.senior || "长辈友好",
    desc: poiData.desc || "点位详细游玩指南与背景信息。",
    evening: poiData.evening || unit.evening || "",
    tips: poiData.tips || "随行提醒与体能建议。",
    icon: poiData.icon || "📍",
    color: poiData.color || unit.color || "#0284c7"
  };

  currentState.pois[poiId] = newPoi;
  unit.poiIds.push(poiId);
  refreshUnitSequence(unit);

  persistState();
  notifyListeners();
  return poiId;
}

/**
 * Regenerate sequence step labels for a unit
 * @param {object} unit
 */
function refreshUnitSequence(unit) {
  if (!unit || !Array.isArray(unit.poiIds)) return;
  const baseName = currentState.basecamp ? currentState.basecamp.name.split(' ')[0] : "酒店基准点";
  const newSequence = [`① ${baseName} (出发)`];
  unit.poiIds.forEach((id, idx) => {
    const p = currentState.pois[id];
    if (p) {
      newSequence.push(`${getCircledNumber(idx + 2)} ${p.name}`);
    }
  });
  newSequence.push(`${getCircledNumber(unit.poiIds.length + 2)} 返回${baseName}`);
  unit.sequence = newSequence;
}

/**
 * Update attributes of an existing POI
 * @param {string} poiId
 * @param {object} changes
 */
export function updatePoi(poiId, changes) {
  if (!currentState.pois[poiId]) {
    throw new Error(`POI ${poiId} does not exist`);
  }
  currentState.pois[poiId] = {
    ...currentState.pois[poiId],
    ...changes,
    id: poiId // Keep ID immutable
  };
  // Refresh unit sequence if name changed
  const unit = currentState.units[currentState.pois[poiId].unitId];
  if (unit) {
    refreshUnitSequence(unit);
  }
  persistState();
  notifyListeners();
}

/**
 * Delete a POI from a travel unit
 * @param {string} unitId
 * @param {string} poiId
 */
export function deletePoi(unitId, poiId) {
  if (currentState.units[unitId]) {
    currentState.units[unitId].poiIds = currentState.units[unitId].poiIds.filter(id => id !== poiId);
    // Reindex remaining POIs
    currentState.units[unitId].poiIds.forEach((id, idx) => {
      if (currentState.pois[id]) {
        currentState.pois[id].orderIndex = idx + 1;
        currentState.pois[id].step = getCircledNumber(idx + 2);
      }
    });
    refreshUnitSequence(currentState.units[unitId]);
  }
  delete currentState.pois[poiId];
  persistState();
  notifyListeners();
}

/**
 * Reorder POIs in a travel unit
 * @param {string} unitId
 * @param {string[]} newOrderedPoiIds
 */
export function reorderPois(unitId, newOrderedPoiIds) {
  const unit = currentState.units[unitId];
  if (!unit) {
    throw new Error(`Unit ${unitId} does not exist`);
  }
  unit.poiIds = [...newOrderedPoiIds];
  unit.poiIds.forEach((id, idx) => {
    if (currentState.pois[id]) {
      currentState.pois[id].orderIndex = idx + 1;
      currentState.pois[id].step = getCircledNumber(idx + 2);
    }
  });
  refreshUnitSequence(unit);
  persistState();
  notifyListeners();
}

/**
 * Update attributes of an existing unit
 * @param {string} unitId
 * @param {object} changes
 */
export function updateUnit(unitId, changes) {
  if (!currentState.units[unitId]) {
    throw new Error(`Unit ${unitId} does not exist`);
  }
  currentState.units[unitId] = {
    ...currentState.units[unitId],
    ...changes,
    id: unitId
  };
  persistState();
  notifyListeners();
}

/**
 * Add a new travel unit
 * @param {object} unitData
 * @returns {string} unitId
 */
export function addUnit(unitData) {
  const unitId = unitData.id || `U_${Date.now().toString(36).toUpperCase()}`;
  if (currentState.units && currentState.units[unitId]) {
    console.warn(`[Store] Unit ${unitId} already exists; cannot overwrite existing unit.`);
    throw new Error(`单元代号 ${unitId} 已存在，请使用其他代号`);
  }
  const newUnit = {
    id: unitId,
    name: unitData.name || `新建空间单元 ${unitId}`,
    badge: unitData.badge || `🚩 单元 ${unitId}`,
    badgeColor: unitData.badgeColor || "bg-sky-500/20 text-sky-300 border border-sky-500/30",
    meta: unitData.meta || "自定义独立出行单元",
    desc: unitData.desc || "单元规划说明与游玩亮点。",
    color: unitData.color || "#0284c7",
    style: unitData.style || { weight: 5, opacity: 0.9 },
    poiIds: unitData.poiIds || [],
    ticketInfo: unitData.ticketInfo || ["• 门票政策自主设定"],
    sequence: unitData.sequence || ["① 住宿基准点出发", "② 自定义点位游览", "③ 返回基准点"],
    evening: unitData.evening || "晚间返程休整。",
    tips: unitData.tips || "出行安全与体能调配建议。"
  };
  currentState.units[unitId] = newUnit;
  persistState();
  notifyListeners();
  return unitId;
}

/**
 * Update App Settings (e.g. BYOK Gaode key, routingMode)
 * @param {object} settings
 */
export function updateSettings(settings) {
  currentState.settings = {
    ...currentState.settings,
    ...settings
  };
  persistState();
  notifyListeners();
}

/**
 * Export full workspace state as formatted JSON string
 * @returns {string}
 */
export function exportJson() {
  return JSON.stringify(currentState, null, 2);
}

/**
 * Import and replace entire workspace state from JSON string
 * @param {string} jsonString
 * @returns {boolean}
 */
export function importJson(jsonString) {
  try {
    if (typeof jsonString !== 'string' || !jsonString.trim()) {
      return false;
    }
    const parsed = JSON.parse(jsonString);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error("Invalid workspace schema: root must be an object");
    }
    if (!parsed.version || !parsed.units || !parsed.pois || !parsed.basecamp) {
      throw new Error("Invalid workspace schema: missing required fields");
    }
    if (typeof parsed.units !== 'object' || Array.isArray(parsed.units)) {
      throw new Error("Invalid workspace schema: units must be an object");
    }
    if (typeof parsed.pois !== 'object' || Array.isArray(parsed.pois)) {
      throw new Error("Invalid workspace schema: pois must be an object");
    }
    if (typeof parsed.basecamp !== 'object' || Array.isArray(parsed.basecamp)) {
      throw new Error("Invalid workspace schema: basecamp must be an object");
    }

    // Validate and safely populate default fields for meta
    if (!parsed.meta || typeof parsed.meta !== 'object' || Array.isArray(parsed.meta)) {
      parsed.meta = {
        title: "导入旅行规划工作区",
        activeUnitId: "ALL",
        activeTileLayer: "amap",
        updatedAt: new Date().toISOString()
      };
    } else {
      if (!parsed.meta.activeUnitId) {
        parsed.meta.activeUnitId = "ALL";
      }
      if (!parsed.meta.activeTileLayer) {
        parsed.meta.activeTileLayer = "amap";
      }
      if (!parsed.meta.title) {
        parsed.meta.title = "导入旅行规划工作区";
      }
      parsed.meta.updatedAt = new Date().toISOString();
    }

    if (!parsed.settings || typeof parsed.settings !== 'object' || Array.isArray(parsed.settings)) {
      parsed.settings = {
        gaodeApiKey: "",
        routingMode: "walking"
      };
    }

    currentState = parsed;
    persistState();
    notifyListeners();
    return true;
  } catch (err) {
    console.error("[Store] importJson failed:", err);
    return false;
  }
}

/**
 * Reset workspace to factory default reference dataset
 */
export function resetToReferenceData() {
  currentState = cloneState(REFERENCE_WORKSPACE);
  persistState();
  notifyListeners();
}

/**
 * Subscribe to state mutation events
 * @param {(state: typeof REFERENCE_WORKSPACE) => void} listener
 * @returns {() => void} unsubscribe function
 */
export function subscribe(listener) {
  listeners.add(listener);
  // Immediately emit current state to new subscriber
  try {
    listener(cloneState(currentState));
  } catch (err) {
    console.error("[Store] Initial subscriber error:", err);
  }
  return () => {
    listeners.delete(listener);
  };
}

// Attach to window.AppStore for convenience and console debugging
if (typeof window !== 'undefined') {
  window.AppStore = {
    getWorkspace,
    getActiveUnit,
    setActiveUnit,
    setActiveTileLayer,
    addPoi,
    updatePoi,
    deletePoi,
    reorderPois,
    addUnit,
    updateUnit,
    updateSettings,
    saveToLocalStorage,
    exportJson,
    importJson,
    resetToReferenceData,
    subscribe,
    REFERENCE_WORKSPACE,
    STORAGE_KEY,
    LEGACY_STORAGE_KEY
  };
  window.store = window.AppStore;
}
