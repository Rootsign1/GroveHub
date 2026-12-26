(function () {
  const GroveFit = (window.GroveFit = window.GroveFit || {});

  function _models() {
    return GroveFit.Models;
  }

  // Compendium of Physical Activities (Ainsworth et al.) aligned MET database.
  // 86 curated Chinese fitness exercises spanning all 8 muscle/activity groups.
  const BUILT_IN_EXERCISES = [
    // ==================== 胸部 (chest: 10) ====================
    {
      id: 'chest_barbell_bench',
      name: '杠铃平板卧推',
      aliases: ['卧推', '平板卧推', '推胸', 'wt', 'glwt', 'pbwt', 'bench press', 'barbell bench'],
      muscleGroup: 'chest',
      exerciseType: 'strength',
      loadType: 'weighted',
      baseMet: 5.8,
      restMet: 2.3,
      defaultReps: 10,
      secPerRep: 3.2,
      defaultRestSec: 90,
      defaultLoadKg: 50,
      defaultDurationMin: 0,
      tip: '肩胛骨收紧下沉，下放至胸骨中下段并控制离心节奏'
    },
    {
      id: 'chest_incline_barbell_bench',
      name: '上斜杠铃卧推',
      aliases: ['上斜卧推', '上胸卧推', 'sxwt', 'sxglwt', 'incline bench press'],
      muscleGroup: 'chest',
      exerciseType: 'strength',
      loadType: 'weighted',
      baseMet: 5.6,
      restMet: 2.2,
      defaultReps: 10,
      secPerRep: 3.2,
      defaultRestSec: 90,
      defaultLoadKg: 40,
      defaultDurationMin: 0,
      tip: '凳面调至 30° 左右，落点在上胸锁骨下方以强化胸大肌上束'
    },
    {
      id: 'chest_dumbbell_bench',
      name: '哑铃平板卧推',
      aliases: ['哑铃卧推', '平推', 'ylwt', 'ylpbwt', 'dumbbell bench press', 'db press'],
      muscleGroup: 'chest',
      exerciseType: 'strength',
      loadType: 'weighted',
      baseMet: 5.5,
      restMet: 2.2,
      defaultReps: 10,
      secPerRep: 3.2,
      defaultRestSec: 75,
      defaultLoadKg: 30,
      defaultDurationMin: 0,
      tip: '双侧哑铃总重量记为负重，底部适度拉伸胸肌，顶峰不过度碰撞'
    },
    {
      id: 'chest_incline_dumbbell_bench',
      name: '上斜哑铃卧推',
      aliases: ['上斜哑铃', '上斜推胸', 'sxylwt', 'incline dumbbell press'],
      muscleGroup: 'chest',
      exerciseType: 'strength',
      loadType: 'weighted',
      baseMet: 5.4,
      restMet: 2.2,
      defaultReps: 10,
      secPerRep: 3.2,
      defaultRestSec: 75,
      defaultLoadKg: 28,
      defaultDurationMin: 0,
      tip: '肘关节与躯干保持约 45° 夹角，避免耸肩代偿'
    },
    {
      id: 'chest_machine_press',
      name: '坐姿器械推胸',
      aliases: ['器械推胸', '坐姿推胸', 'qxtx', 'zztx', 'chest press machine'],
      muscleGroup: 'chest',
      exerciseType: 'strength',
      loadType: 'weighted',
      baseMet: 5.0,
      restMet: 2.0,
      defaultReps: 12,
      secPerRep: 3.0,
      defaultRestSec: 60,
      defaultLoadKg: 40,
      defaultDurationMin: 0,
      tip: '座椅高度调至把手平齐胸中段，轨迹稳定适合力竭冲刺'
    },
    {
      id: 'chest_pec_deck',
      name: '蝴蝶机夹胸',
      aliases: ['夹胸', '器械夹胸', 'hdj', 'hdjjx', 'jx', 'pec deck', 'chest fly'],
      muscleGroup: 'chest',
      exerciseType: 'strength',
      loadType: 'weighted',
      baseMet: 4.3,
      restMet: 1.9,
      defaultReps: 12,
      secPerRep: 3.2,
      defaultRestSec: 60,
      defaultLoadKg: 35,
      defaultDurationMin: 0,
      tip: '手肘微屈固定角度，用胸大肌带动大臂向中线挤压停顿 1 秒'
    },
    {
      id: 'chest_cable_fly',
      name: '龙门架绳索夹胸',
      aliases: ['绳索夹胸', '高位夹胸', '低位夹胸', 'lmj', 'ssjx', 'cable fly', 'cable crossover'],
      muscleGroup: 'chest',
      exerciseType: 'strength',
      loadType: 'weighted',
      baseMet: 4.5,
      restMet: 1.9,
      defaultReps: 12,
      secPerRep: 3.2,
      defaultRestSec: 60,
      defaultLoadKg: 20,
      defaultDurationMin: 0,
      tip: '身体微微前倾，保持全程持续张力，专注胸肌内侧收缩'
    },
    {
      id: 'chest_dumbbell_fly',
      name: '哑铃平板飞鸟',
      aliases: ['哑铃飞鸟', '仰卧飞鸟', 'ylfn', 'fn', 'dumbbell fly'],
      muscleGroup: 'chest',
      exerciseType: 'strength',
      loadType: 'weighted',
      baseMet: 4.4,
      restMet: 1.9,
      defaultReps: 12,
      secPerRep: 3.4,
      defaultRestSec: 60,
      defaultLoadKg: 16,
      defaultDurationMin: 0,
      tip: '如同环抱大树，离心下放至胸大肌充分拉伸即可，勿过低拉伤肩前束'
    },
    {
      id: 'chest_pushup',
      name: '俯卧撑',
      aliases: ['标准俯卧撑', '徒手推胸', 'fwc', 'pushup', 'push up', 'push-up'],
      muscleGroup: 'chest',
      exerciseType: 'strength',
      loadType: 'bodyweight',
      baseMet: 5.2,
      restMet: 2.1,
      defaultReps: 15,
      secPerRep: 2.6,
      defaultRestSec: 60,
      defaultLoadKg: 0,
      defaultDurationMin: 0,
      tip: '核心收紧保持头肩髋踝一线，胸部贴近地面后发力推起'
    },
    {
      id: 'chest_dips',
      name: '双杠臂屈伸',
      aliases: ['双杠撑', '臂屈伸', '下胸', 'sgbqs', 'bqs', 'dips', 'chest dips'],
      muscleGroup: 'chest',
      exerciseType: 'strength',
      loadType: 'bodyweight',
      baseMet: 6.0,
      restMet: 2.3,
      defaultReps: 10,
      secPerRep: 3.0,
      defaultRestSec: 75,
      defaultLoadKg: 0,
      defaultDurationMin: 0,
      tip: '躯干适度前倾偏重下胸，直立则更多刺激肱三头肌'
    },

    // ==================== 背部 (back: 11) ====================
    {
      id: 'back_pullup',
      name: '引体向上',
      aliases: ['正手引体', '宽距引体', 'ytxs', 'yt', 'pullup', 'pull up', 'chin up'],
      muscleGroup: 'back',
      exerciseType: 'strength',
      loadType: 'bodyweight',
      baseMet: 6.2,
      restMet: 2.4,
      defaultReps: 8,
      secPerRep: 3.5,
      defaultRestSec: 90,
      defaultLoadKg: 0,
      defaultDurationMin: 0,
      tip: '先沉肩启动背阔肌，下巴过杠后缓慢控制下放'
    },
    {
      id: 'back_assisted_pullup',
      name: '器械辅助引体向上',
      aliases: ['辅助引体', '助力引体', 'fzyt', 'assisted pullup'],
      muscleGroup: 'back',
      exerciseType: 'strength',
      loadType: 'bodyweight',
      baseMet: 5.0,
      restMet: 2.1,
      defaultReps: 10,
      secPerRep: 3.3,
      defaultRestSec: 75,
      defaultLoadKg: 0,
      defaultDurationMin: 0,
      tip: '通过配重托垫减少自重负担，逐步降低辅助配重迈向标准引体'
    },
    {
      id: 'back_lat_pulldown',
      name: '高位下拉',
      aliases: ['宽距下拉', '背阔肌下拉', 'gwxl', 'xl', 'lat pulldown', 'pulldown'],
      muscleGroup: 'back',
      exerciseType: 'strength',
      loadType: 'weighted',
      baseMet: 5.2,
      restMet: 2.1,
      defaultReps: 12,
      secPerRep: 3.2,
      defaultRestSec: 60,
      defaultLoadKg: 45,
      defaultDurationMin: 0,
      tip: '挺胸微后仰，想象手肘向下向内贴近肋骨两侧'
    },
    {
      id: 'back_close_pulldown',
      name: '窄距对握下拉',
      aliases: ['V把下拉', '对握下拉', 'zjxl', 'dwxl', 'close grip pulldown'],
      muscleGroup: 'back',
      exerciseType: 'strength',
      loadType: 'weighted',
      baseMet: 5.1,
      restMet: 2.1,
      defaultReps: 12,
      secPerRep: 3.2,
      defaultRestSec: 60,
      defaultLoadKg: 45,
      defaultDurationMin: 0,
      tip: '手肘贴近身体沿垂直轨道下压，深层刺激背阔肌下沿'
    },
    {
      id: 'back_barbell_row',
      name: '杠铃俯身划船',
      aliases: ['杠铃划船', '俯身划船', 'glhc', 'fshc', 'barbell row', 'bent over row'],
      muscleGroup: 'back',
      exerciseType: 'strength',
      loadType: 'weighted',
      baseMet: 6.0,
      restMet: 2.4,
      defaultReps: 10,
      secPerRep: 3.2,
      defaultRestSec: 90,
      defaultLoadKg: 50,
      defaultDurationMin: 0,
      tip: '屈髋俯身保持脊柱中立，将杠铃拉向脐部附近并夹紧中背'
    },
    {
      id: 'back_dumbbell_row',
      name: '单臂哑铃划船',
      aliases: ['哑铃划船', '单手划船', 'dbylhc', 'ylhc', 'dumbbell row', 'one arm row'],
      muscleGroup: 'back',
      exerciseType: 'strength',
      loadType: 'weighted',
      baseMet: 5.4,
      restMet: 2.2,
      defaultReps: 12,
      secPerRep: 3.4,
      defaultRestSec: 60,
      defaultLoadKg: 20,
      defaultDurationMin: 0,
      tip: '单侧交替完成，哑铃沿弧线拉向髋部，避免身体大幅扭转借力'
    },
    {
      id: 'back_seated_cable_row',
      name: '坐姿绳索划船',
      aliases: ['坐姿划船', '绳索划船', 'zzhc', 'sshc', 'seated cable row', 'cable row'],
      muscleGroup: 'back',
      exerciseType: 'strength',
      loadType: 'weighted',
      baseMet: 5.2,
      restMet: 2.1,
      defaultReps: 12,
      secPerRep: 3.2,
      defaultRestSec: 60,
      defaultLoadKg: 45,
      defaultDurationMin: 0,
      tip: '腰背挺直不弓腰，拉至腹部停顿挤压肩胛骨，回放时充分前伸'
    },
    {
      id: 'back_machine_row',
      name: '器械坐姿划船',
      aliases: ['器械划船', '胸托划船', 'qxhc', 'machine row', 'chest supported row'],
      muscleGroup: 'back',
      exerciseType: 'strength',
      loadType: 'weighted',
      baseMet: 5.0,
      restMet: 2.0,
      defaultReps: 12,
      secPerRep: 3.2,
      defaultRestSec: 60,
      defaultLoadKg: 40,
      defaultDurationMin: 0,
      tip: '胸部轻贴靠垫减少下背压力，专注菱形肌与中斜方肌收缩'
    },
    {
      id: 'back_tbar_row',
      name: 'T杆划船',
      aliases: ['地雷管划船', 'T型划船', 'tghc', 'tbar', 't-bar row'],
      muscleGroup: 'back',
      exerciseType: 'strength',
      loadType: 'weighted',
      baseMet: 5.8,
      restMet: 2.3,
      defaultReps: 10,
      secPerRep: 3.2,
      defaultRestSec: 75,
      defaultLoadKg: 45,
      defaultDurationMin: 0,
      tip: '稳定髋部铰链姿态，增强背部整体厚度'
    },
    {
      id: 'back_straight_arm_pulldown',
      name: '直臂下压',
      aliases: ['绳索直臂下压', '孤立背阔', 'zbxy', 'straight arm pulldown'],
      muscleGroup: 'back',
      exerciseType: 'strength',
      loadType: 'weighted',
      baseMet: 4.2,
      restMet: 1.9,
      defaultReps: 14,
      secPerRep: 3.0,
      defaultRestSec: 45,
      defaultLoadKg: 20,
      defaultDurationMin: 0,
      tip: '手肘微屈锁死，以肩关节为轴将横杆压至大腿前侧'
    },
    {
      id: 'back_hyperextension',
      name: '山羊挺身',
      aliases: ['罗马椅挺身', '下背伸展', '竖脊肌', 'syts', 'hyperextension', 'back extension'],
      muscleGroup: 'back',
      exerciseType: 'strength',
      loadType: 'bodyweight',
      baseMet: 4.5,
      restMet: 1.9,
      defaultReps: 15,
      secPerRep: 3.0,
      defaultRestSec: 60,
      defaultLoadKg: 0,
      defaultDurationMin: 0,
      tip: '抬至躯干与下肢呈一条直线即可，避免过度反弓腰椎'
    },

    // ==================== 腿臀 (legs: 13) ====================
    {
      id: 'legs_barbell_squat',
      name: '杠铃深蹲',
      aliases: ['深蹲', '颈后深蹲', '自由深蹲', 'sd', 'glsd', 'squat', 'barbell squat'],
      muscleGroup: 'legs',
      exerciseType: 'strength',
      loadType: 'weighted',
      baseMet: 6.5,
      restMet: 2.5,
      defaultReps: 8,
      secPerRep: 3.8,
      defaultRestSec: 120,
      defaultLoadKg: 60,
      defaultDurationMin: 0,
      tip: '核心吸气加压，屈髋屈膝同步下蹲至大腿平行地面，膝盖顺脚尖方向'
    },
    {
      id: 'legs_goblet_squat',
      name: '高脚杯哑铃深蹲',
      aliases: ['高脚杯深蹲', '哑铃深蹲', 'gjbsd', 'ylsd', 'goblet squat'],
      muscleGroup: 'legs',
      exerciseType: 'strength',
      loadType: 'weighted',
      baseMet: 5.8,
      restMet: 2.3,
      defaultReps: 12,
      secPerRep: 3.4,
      defaultRestSec: 75,
      defaultLoadKg: 16,
      defaultDurationMin: 0,
      tip: '双手捧住哑铃于胸前，天然维持躯干挺直，对新手极友好'
    },
    {
      id: 'legs_smith_squat',
      name: '史密斯深蹲',
      aliases: ['史密斯机深蹲', 'smssd', 'smith squat'],
      muscleGroup: 'legs',
      exerciseType: 'strength',
      loadType: 'weighted',
      baseMet: 5.8,
      restMet: 2.3,
      defaultReps: 10,
      secPerRep: 3.5,
      defaultRestSec: 90,
      defaultLoadKg: 50,
      defaultDurationMin: 0,
      tip: '双脚可略微前移，集中刺激股四头肌与臀大肌'
    },
    {
      id: 'legs_leg_press',
      name: '倒蹬机腿举',
      aliases: ['倒蹬', '腿举', '45度倒蹬', 'dd', 'tj', 'leg press'],
      muscleGroup: 'legs',
      exerciseType: 'strength',
      loadType: 'weighted',
      baseMet: 6.0,
      restMet: 2.4,
      defaultReps: 12,
      secPerRep: 3.4,
      defaultRestSec: 90,
      defaultLoadKg: 100,
      defaultDurationMin: 0,
      tip: '下背与尾椎全程紧贴靠垫，蹬伸顶点切勿完全锁死膝关节'
    },
    {
      id: 'legs_conventional_deadlift',
      name: '传统杠铃硬拉',
      aliases: ['硬拉', '传统硬拉', '杠铃硬拉', 'yl', 'glyl', 'deadlift'],
      muscleGroup: 'legs',
      exerciseType: 'strength',
      loadType: 'weighted',
      baseMet: 6.8,
      restMet: 2.6,
      defaultReps: 6,
      secPerRep: 4.2,
      defaultRestSec: 120,
      defaultLoadKg: 80,
      defaultDurationMin: 0,
      tip: '杠铃紧贴胫骨垂直上拉，蹬地与伸髋协同完成，严禁圆背起拉'
    },
    {
      id: 'legs_romanian_deadlift',
      name: '罗马尼亚硬拉 (RDL)',
      aliases: ['罗马尼亚硬拉', '直腿硬拉', '哑铃硬拉', 'rdl', 'lmnyyl', 'romanian deadlift'],
      muscleGroup: 'legs',
      exerciseType: 'strength',
      loadType: 'weighted',
      baseMet: 6.0,
      restMet: 2.3,
      defaultReps: 10,
      secPerRep: 3.6,
      defaultRestSec: 90,
      defaultLoadKg: 50,
      defaultDurationMin: 0,
      tip: '膝微屈固定，屈髋向后推臀感受腘绳肌强烈牵拉后夹臀起身'
    },
    {
      id: 'legs_bulgarian_split_squat',
      name: '保加利亚分腿蹲',
      aliases: ['保加利亚蹲', '分腿蹲', '单腿蹲', 'bjly', 'ftd', 'bulgarian split squat'],
      muscleGroup: 'legs',
      exerciseType: 'strength',
      loadType: 'weighted',
      baseMet: 6.2,
      restMet: 2.4,
      defaultReps: 10,
      secPerRep: 3.8,
      defaultRestSec: 75,
      defaultLoadKg: 20,
      defaultDurationMin: 0,
      tip: '后脚脚背轻放卧推凳，重心放在前腿全脚掌，臀腿塑形王牌'
    },
    {
      id: 'legs_walking_lunge',
      name: '哑铃弓步蹲',
      aliases: ['弓步蹲', '箭步蹲', '行进弓步蹲', 'gbd', 'jbd', 'lunge', 'walking lunge'],
      muscleGroup: 'legs',
      exerciseType: 'strength',
      loadType: 'weighted',
      baseMet: 6.0,
      restMet: 2.3,
      defaultReps: 12,
      secPerRep: 3.4,
      defaultRestSec: 75,
      defaultLoadKg: 20,
      defaultDurationMin: 0,
      tip: '跨步稳健，下蹲时双膝接近 90°，躯干保持稳定不晃动'
    },
    {
      id: 'legs_hip_thrust',
      name: '杠铃臀推',
      aliases: ['臀推', '臀桥', '负重臀桥', 'tt', 'tq', 'gltt', 'hip thrust', 'glute bridge'],
      muscleGroup: 'legs',
      exerciseType: 'strength',
      loadType: 'weighted',
      baseMet: 5.6,
      restMet: 2.2,
      defaultReps: 12,
      secPerRep: 3.2,
      defaultRestSec: 75,
      defaultLoadKg: 60,
      defaultDurationMin: 0,
      tip: '上背肩胛下沿抵凳，下巴微收，顶峰骨盆后倾挤压臀大肌 1 秒'
    },
    {
      id: 'legs_leg_extension',
      name: '坐姿腿屈伸',
      aliases: ['腿屈伸', '股四头肌', 'zztqs', 'tqs', 'leg extension'],
      muscleGroup: 'legs',
      exerciseType: 'strength',
      loadType: 'weighted',
      baseMet: 4.5,
      restMet: 1.9,
      defaultReps: 12,
      secPerRep: 3.2,
      defaultRestSec: 60,
      defaultLoadKg: 40,
      defaultDurationMin: 0,
      tip: '膝关节对齐器械转轴，伸直顶峰停顿收缩股四头肌'
    },
    {
      id: 'legs_leg_curl',
      name: '腿弯举（俯卧/坐姿）',
      aliases: ['俯卧腿弯举', '坐姿腿弯举', '腿后侧', 'twj', 'leg curl', 'hamstring curl'],
      muscleGroup: 'legs',
      exerciseType: 'strength',
      loadType: 'weighted',
      baseMet: 4.4,
      restMet: 1.9,
      defaultReps: 12,
      secPerRep: 3.2,
      defaultRestSec: 60,
      defaultLoadKg: 35,
      defaultDurationMin: 0,
      tip: '骨盆贴紧垫面，勾腿发力孤立刺激大腿后侧腘绳肌'
    },
    {
      id: 'legs_standing_calf_raise',
      name: '站姿提踵',
      aliases: ['提踵', '小腿提踵', '坐姿提踵', 'tz', 'zztz', 'calf raise'],
      muscleGroup: 'legs',
      exerciseType: 'strength',
      loadType: 'weighted',
      baseMet: 4.0,
      restMet: 1.8,
      defaultReps: 15,
      secPerRep: 2.6,
      defaultRestSec: 45,
      defaultLoadKg: 40,
      defaultDurationMin: 0,
      tip: '脚跟充分下沉拉伸跟腱，踮起至最高点停顿 1 秒'
    },
    {
      id: 'legs_bodyweight_squat',
      name: '徒手深蹲',
      aliases: ['自重深蹲', '空气深蹲', 'tssd', 'zzsd', 'air squat', 'bodyweight squat'],
      muscleGroup: 'legs',
      exerciseType: 'strength',
      loadType: 'bodyweight',
      baseMet: 5.5,
      restMet: 2.1,
      defaultReps: 20,
      secPerRep: 2.5,
      defaultRestSec: 45,
      defaultLoadKg: 0,
      defaultDurationMin: 0,
      tip: '居家零器械高效练腿，节奏连贯控制重心在足中'
    },

    // ==================== 肩部 (shoulders: 8) ====================
    {
      id: 'shoulders_overhead_press',
      name: '站姿杠铃推举',
      aliases: ['推举', '杠铃推举', '过头推举', 'ohp', 'gltj', 'tj', 'overhead press', 'military press'],
      muscleGroup: 'shoulders',
      exerciseType: 'strength',
      loadType: 'weighted',
      baseMet: 5.6,
      restMet: 2.2,
      defaultReps: 8,
      secPerRep: 3.2,
      defaultRestSec: 90,
      defaultLoadKg: 35,
      defaultDurationMin: 0,
      tip: '夹臀收腹稳住骨盆，杠铃沿鼻尖前垂直推至头顶上方'
    },
    {
      id: 'shoulders_dumbbell_press',
      name: '坐姿哑铃推举',
      aliases: ['哑铃推肩', '推肩', '哑铃推举', 'yltj', 'zztj', 'dumbbell shoulder press'],
      muscleGroup: 'shoulders',
      exerciseType: 'strength',
      loadType: 'weighted',
      baseMet: 5.2,
      restMet: 2.1,
      defaultReps: 10,
      secPerRep: 3.2,
      defaultRestSec: 75,
      defaultLoadKg: 24,
      defaultDurationMin: 0,
      tip: '肘部略微在肩胛平面前移 15°-30°，对肩关节更安全'
    },
    {
      id: 'shoulders_machine_press',
      name: '器械坐姿推肩',
      aliases: ['器械推肩', '坐姿推肩', 'qxtj', 'shoulder press machine'],
      muscleGroup: 'shoulders',
      exerciseType: 'strength',
      loadType: 'weighted',
      baseMet: 4.8,
      restMet: 2.0,
      defaultReps: 12,
      secPerRep: 3.0,
      defaultRestSec: 60,
      defaultLoadKg: 30,
      defaultDurationMin: 0,
      tip: '背部紧贴靠垫，推起时肘关节微留余地不完全锁死'
    },
    {
      id: 'shoulders_lateral_raise',
      name: '哑铃侧平举',
      aliases: ['侧平举', '肩中束', 'cpj', 'ylcpj', 'lateral raise', 'side raise'],
      muscleGroup: 'shoulders',
      exerciseType: 'strength',
      loadType: 'weighted',
      baseMet: 4.2,
      restMet: 1.9,
      defaultReps: 15,
      secPerRep: 2.8,
      defaultRestSec: 45,
      defaultLoadKg: 12,
      defaultDurationMin: 0,
      tip: '小重量多控制，手肘引领向斜前方抬至略低于肩高，避免斜方肌耸肩'
    },
    {
      id: 'shoulders_cable_lateral_raise',
      name: '绳索单臂侧平举',
      aliases: ['绳索侧平举', '龙门架侧平举', 'sscpj', 'cable lateral raise'],
      muscleGroup: 'shoulders',
      exerciseType: 'strength',
      loadType: 'weighted',
      baseMet: 4.2,
      restMet: 1.9,
      defaultReps: 15,
      secPerRep: 3.0,
      defaultRestSec: 45,
      defaultLoadKg: 8,
      defaultDurationMin: 0,
      tip: '滑轮调至腕部高度，在动作起始段即可给三角肌中束持续张力'
    },
    {
      id: 'shoulders_rear_delt_fly',
      name: '反向蝴蝶机（后束）',
      aliases: ['反向飞鸟', '后束飞鸟', '三角肌后束', 'fxhdj', 'fxfn', 'rear delt fly', 'reverse pec deck'],
      muscleGroup: 'shoulders',
      exerciseType: 'strength',
      loadType: 'weighted',
      baseMet: 4.1,
      restMet: 1.8,
      defaultReps: 15,
      secPerRep: 3.0,
      defaultRestSec: 45,
      defaultLoadKg: 25,
      defaultDurationMin: 0,
      tip: '胸靠垫沉肩，向两侧外展而非过度夹背，专注肩后束孤立发力'
    },
    {
      id: 'shoulders_face_pull',
      name: '绳索面拉',
      aliases: ['面拉', '龙门架面拉', 'ml', 'ssml', 'face pull'],
      muscleGroup: 'shoulders',
      exerciseType: 'strength',
      loadType: 'weighted',
      baseMet: 4.3,
      restMet: 1.9,
      defaultReps: 15,
      secPerRep: 3.0,
      defaultRestSec: 45,
      defaultLoadKg: 20,
      defaultDurationMin: 0,
      tip: '拉向额头两侧同时做肩外旋，兼顾后束塑造与肩袖健康'
    },
    {
      id: 'shoulders_front_raise',
      name: '哑铃前平举',
      aliases: ['前平举', '肩前束', 'qpj', 'ylqpj', 'front raise'],
      muscleGroup: 'shoulders',
      exerciseType: 'strength',
      loadType: 'weighted',
      baseMet: 4.1,
      restMet: 1.8,
      defaultReps: 12,
      secPerRep: 3.0,
      defaultRestSec: 45,
      defaultLoadKg: 12,
      defaultDurationMin: 0,
      tip: '身体稳定不后仰借力，抬至与肩平齐后缓慢下放'
    },

    // ==================== 手臂 (arms: 9) ====================
    {
      id: 'arms_barbell_curl',
      name: '杠铃弯举',
      aliases: ['二头弯举', '曲杆弯举', '弯举', 'glwj', 'wj', 'etwj', 'barbell curl', 'ez bar curl'],
      muscleGroup: 'arms',
      exerciseType: 'strength',
      loadType: 'weighted',
      baseMet: 4.2,
      restMet: 1.8,
      defaultReps: 12,
      secPerRep: 3.0,
      defaultRestSec: 60,
      defaultLoadKg: 25,
      defaultDurationMin: 0,
      tip: '大臂夹紧躯干两侧固定，仅屈肘向上弯举并挤压肱二头肌'
    },
    {
      id: 'arms_dumbbell_curl',
      name: '哑铃交替弯举',
      aliases: ['哑铃弯举', '二头哑铃', 'ylwj', 'dumbbell curl', 'bicep curl'],
      muscleGroup: 'arms',
      exerciseType: 'strength',
      loadType: 'weighted',
      baseMet: 4.1,
      restMet: 1.8,
      defaultReps: 12,
      secPerRep: 3.2,
      defaultRestSec: 45,
      defaultLoadKg: 16,
      defaultDurationMin: 0,
      tip: '向上弯举时小指略微旋外，充分刺激肱二头肌长短头'
    },
    {
      id: 'arms_hammer_curl',
      name: '锤式哑铃弯举',
      aliases: ['锤式弯举', '肱肌', '小臂', 'cswj', 'hammer curl'],
      muscleGroup: 'arms',
      exerciseType: 'strength',
      loadType: 'weighted',
      baseMet: 4.1,
      restMet: 1.8,
      defaultReps: 12,
      secPerRep: 3.0,
      defaultRestSec: 45,
      defaultLoadKg: 18,
      defaultDurationMin: 0,
      tip: '掌心相对中立握，重点强化肱肌与前臂肱桡肌厚度'
    },
    {
      id: 'arms_preacher_curl',
      name: '牧师凳弯举',
      aliases: ['斜托弯举', '牧师凳', 'msdwj', 'preacher curl'],
      muscleGroup: 'arms',
      exerciseType: 'strength',
      loadType: 'weighted',
      baseMet: 4.0,
      restMet: 1.8,
      defaultReps: 12,
      secPerRep: 3.2,
      defaultRestSec: 60,
      defaultLoadKg: 20,
      defaultDurationMin: 0,
      tip: '彻底杜绝身体摆动借力，离心阶段控制慢放'
    },
    {
      id: 'arms_cable_curl',
      name: '绳索二头弯举',
      aliases: ['龙门架弯举', '低位绳索弯举', 'sswj', 'cable curl'],
      muscleGroup: 'arms',
      exerciseType: 'strength',
      loadType: 'weighted',
      baseMet: 4.0,
      restMet: 1.8,
      defaultReps: 14,
      secPerRep: 3.0,
      defaultRestSec: 45,
      defaultLoadKg: 20,
      defaultDurationMin: 0,
      tip: '低位滑轮提供全程均匀阻力，顶峰收缩感极佳'
    },
    {
      id: 'arms_tricep_pushdown',
      name: '绳索下压（三头）',
      aliases: ['三头下压', '龙门架下压', '麻绳下压', 'stxy', 'ssxy', 'tricep pushdown', 'cable pushdown'],
      muscleGroup: 'arms',
      exerciseType: 'strength',
      loadType: 'weighted',
      baseMet: 4.2,
      restMet: 1.8,
      defaultReps: 12,
      secPerRep: 3.0,
      defaultRestSec: 45,
      defaultLoadKg: 25,
      defaultDurationMin: 0,
      tip: '大臂紧贴体侧不动，下压至底端向两侧略微撇开绳尾'
    },
    {
      id: 'arms_overhead_tricep_ext',
      name: '颈后臂屈伸',
      aliases: ['过头臂屈伸', '三头长头', '哑铃颈后', 'jhbqs', 'overhead tricep extension'],
      muscleGroup: 'arms',
      exerciseType: 'strength',
      loadType: 'weighted',
      baseMet: 4.2,
      restMet: 1.8,
      defaultReps: 12,
      secPerRep: 3.2,
      defaultRestSec: 60,
      defaultLoadKg: 16,
      defaultDurationMin: 0,
      tip: '过头伸展充分拉长肱三头肌长头，手肘朝前不外翻'
    },
    {
      id: 'arms_skull_crusher',
      name: '仰卧杠铃臂屈伸',
      aliases: ['碎颅者', '仰卧臂屈伸', 'slz', 'ywbqs', 'skull crusher', 'lying tricep extension'],
      muscleGroup: 'arms',
      exerciseType: 'strength',
      loadType: 'weighted',
      baseMet: 4.4,
      restMet: 1.9,
      defaultReps: 10,
      secPerRep: 3.2,
      defaultRestSec: 60,
      defaultLoadKg: 22,
      defaultDurationMin: 0,
      tip: '曲杆下放至额头上方略后方，保护肘关节同时增强伸展感'
    },
    {
      id: 'arms_bench_dip',
      name: '凳上反屈伸',
      aliases: ['坐姿臂屈伸', '反屈伸', 'dsfqs', 'fqs', 'bench dip'],
      muscleGroup: 'arms',
      exerciseType: 'strength',
      loadType: 'bodyweight',
      baseMet: 4.5,
      restMet: 1.9,
      defaultReps: 15,
      secPerRep: 2.6,
      defaultRestSec: 45,
      defaultLoadKg: 0,
      defaultDurationMin: 0,
      tip: '手肘向正后方弯曲，下放至大臂平行地面即可避免肩前过度拉伸'
    },

    // ==================== 核心 (core: 9) ====================
    {
      id: 'core_plank',
      name: '平板支撑',
      aliases: ['平板', '核心静力', 'pbzc', 'pb', 'plank'],
      muscleGroup: 'core',
      exerciseType: 'strength',
      loadType: 'timed',
      baseMet: 3.8,
      restMet: 1.8,
      defaultReps: 60,
      secPerRep: 1.0,
      defaultRestSec: 45,
      defaultLoadKg: 0,
      defaultDurationMin: 0,
      tip: '每组默认 60 秒，夹臀收腹保持耳肩髋踝呈直线，切勿塌腰'
    },
    {
      id: 'core_side_plank',
      name: '侧平板支撑',
      aliases: ['侧桥', '腹斜肌', 'cpbzc', 'side plank'],
      muscleGroup: 'core',
      exerciseType: 'strength',
      loadType: 'timed',
      baseMet: 3.8,
      restMet: 1.8,
      defaultReps: 40,
      secPerRep: 1.0,
      defaultRestSec: 30,
      defaultLoadKg: 0,
      defaultDurationMin: 0,
      tip: '每组默认 40 秒，手肘位于肩正下方，顶起髋部强化腹斜肌'
    },
    {
      id: 'core_crunch',
      name: '卷腹',
      aliases: ['仰卧卷腹', '练腹', '腹肌', 'jf', 'ywjf', 'crunch', 'sit up'],
      muscleGroup: 'core',
      exerciseType: 'strength',
      loadType: 'bodyweight',
      baseMet: 4.2,
      restMet: 1.8,
      defaultReps: 20,
      secPerRep: 2.4,
      defaultRestSec: 45,
      defaultLoadKg: 0,
      defaultDurationMin: 0,
      tip: '下背紧贴地面，卷起上背呼气挤压腹直肌，双手轻放耳侧不抱头拉颈'
    },
    {
      id: 'core_cable_crunch',
      name: '跪姿绳索卷腹',
      aliases: ['负重卷腹', '绳索卷腹', 'gzjf', 'ssjf', 'cable crunch'],
      muscleGroup: 'core',
      exerciseType: 'strength',
      loadType: 'weighted',
      baseMet: 4.8,
      restMet: 1.9,
      defaultReps: 15,
      secPerRep: 2.8,
      defaultRestSec: 60,
      defaultLoadKg: 25,
      defaultDurationMin: 0,
      tip: '髋关节固定不动，靠脊柱胸腰段卷曲下拉绳索'
    },
    {
      id: 'core_hanging_leg_raise',
      name: '悬垂举腿',
      aliases: ['单杠举腿', '悬垂抬腿', 'xcjt', 'jt', 'hanging leg raise'],
      muscleGroup: 'core',
      exerciseType: 'strength',
      loadType: 'bodyweight',
      baseMet: 5.5,
      restMet: 2.1,
      defaultReps: 12,
      secPerRep: 3.0,
      defaultRestSec: 60,
      defaultLoadKg: 0,
      defaultDurationMin: 0,
      tip: '控制身体不前后晃动，卷起骨盆带动双腿上抬强化下腹'
    },
    {
      id: 'core_lying_leg_raise',
      name: '仰卧举腿',
      aliases: ['下腹举腿', '反向卷腹', 'ywjt', 'fxjf', 'lying leg raise'],
      muscleGroup: 'core',
      exerciseType: 'strength',
      loadType: 'bodyweight',
      baseMet: 4.5,
      restMet: 1.9,
      defaultReps: 15,
      secPerRep: 2.8,
      defaultRestSec: 45,
      defaultLoadKg: 0,
      defaultDurationMin: 0,
      tip: '下放双腿时下背始终压紧垫面，不离开地面以保护腰椎'
    },
    {
      id: 'core_ab_wheel',
      name: '健腹轮',
      aliases: ['腹肌轮', '跪姿健腹轮', 'jfl', 'fjl', 'ab wheel', 'ab roller'],
      muscleGroup: 'core',
      exerciseType: 'strength',
      loadType: 'bodyweight',
      baseMet: 5.8,
      restMet: 2.2,
      defaultReps: 12,
      secPerRep: 3.4,
      defaultRestSec: 60,
      defaultLoadKg: 0,
      defaultDurationMin: 0,
      tip: '微含胸骨盆后倾，推出至核心可控最远点后收腹拉回'
    },
    {
      id: 'core_russian_twist',
      name: '俄罗斯转体',
      aliases: ['转体', '人鱼线', 'elszt', 'zt', 'russian twist'],
      muscleGroup: 'core',
      exerciseType: 'strength',
      loadType: 'bodyweight',
      baseMet: 4.6,
      restMet: 1.9,
      defaultReps: 20,
      secPerRep: 2.0,
      defaultRestSec: 45,
      defaultLoadKg: 0,
      defaultDurationMin: 0,
      tip: '挺胸直背微后倾，由胸椎带动双手向左右两侧交替旋转'
    },
    {
      id: 'core_dead_bug',
      name: '死虫式核心控制',
      aliases: ['死虫', '核心抗伸展', 'sc', 'scs', 'dead bug'],
      muscleGroup: 'core',
      exerciseType: 'strength',
      loadType: 'bodyweight',
      baseMet: 3.8,
      restMet: 1.8,
      defaultReps: 16,
      secPerRep: 3.0,
      defaultRestSec: 45,
      defaultLoadKg: 0,
      defaultDurationMin: 0,
      tip: '对侧手脚缓慢伸展同时保持腰背紧贴地面，深层激活腹横肌'
    },

    // ==================== 有氧 / HIIT (cardio: 20) ====================
    {
      id: 'cardio_treadmill_jog',
      name: '跑步机慢跑',
      aliases: ['跑步机', '慢跑', '室内跑', 'pbj', 'mp', 'pb', 'treadmill', 'jogging'],
      muscleGroup: 'cardio',
      exerciseType: 'cardio',
      loadType: 'cardio',
      baseMet: 7.5,
      restMet: 1.8,
      defaultReps: 0,
      secPerRep: 0,
      defaultRestSec: 0,
      defaultLoadKg: 0,
      defaultDurationMin: 20,
      tip: '配速约 7-8 km/h，心率维持在最大心率的 65%-75% 高效燃脂区间'
    },
    {
      id: 'cardio_outdoor_run',
      name: '户外跑步',
      aliases: ['跑步', '路跑', '夜跑', '晨跑', 'hwpb', 'pb', 'running', 'run'],
      muscleGroup: 'cardio',
      exerciseType: 'cardio',
      loadType: 'cardio',
      baseMet: 9.8,
      restMet: 2.0,
      defaultReps: 0,
      secPerRep: 0,
      defaultRestSec: 0,
      defaultLoadKg: 0,
      defaultDurationMin: 25,
      tip: '常规 8.5-10 km/h 户外配速，落地轻盈保持步频在 170-180 步/分'
    },
    {
      id: 'cardio_incline_walk',
      name: '跑步机爬坡快走',
      aliases: ['爬坡', '坡度走', '12-3-30', 'pp', 'ppkz', 'incline walk'],
      muscleGroup: 'cardio',
      exerciseType: 'cardio',
      loadType: 'cardio',
      baseMet: 6.5,
      restMet: 1.8,
      defaultReps: 0,
      secPerRep: 0,
      defaultRestSec: 0,
      defaultLoadKg: 0,
      defaultDurationMin: 20,
      tip: '坡度 8%-12%、速度 4.5-5.5 km/h，低膝冲击且燃脂效率极高'
    },
    {
      id: 'cardio_brisk_walk',
      name: '户外快走 / 健步走',
      aliases: ['快走', '散步', '健步走', '走路', 'kz', 'jbz', 'walk', 'brisk walking'],
      muscleGroup: 'cardio',
      exerciseType: 'cardio',
      loadType: 'cardio',
      baseMet: 4.3,
      restMet: 1.5,
      defaultReps: 0,
      secPerRep: 0,
      defaultRestSec: 0,
      defaultLoadKg: 0,
      defaultDurationMin: 30,
      tip: '微喘但能自然交谈的步速，日常温和有氧的绝佳选择'
    },
    {
      id: 'cardio_elliptical',
      name: '椭圆机',
      aliases: ['太空漫步机', 'tyj', 'elliptical'],
      muscleGroup: 'cardio',
      exerciseType: 'cardio',
      loadType: 'cardio',
      baseMet: 5.5,
      restMet: 1.7,
      defaultReps: 0,
      secPerRep: 0,
      defaultRestSec: 0,
      defaultLoadKg: 0,
      defaultDurationMin: 20,
      tip: '膝关节零冲击，双手配合推拉调动全身肌群协同燃脂'
    },
    {
      id: 'cardio_spinning',
      name: '动感单车 / 室内骑行',
      aliases: ['动感单车', '健身车', '室内单车', 'dgdc', 'jsc', 'spinning', 'indoor cycling'],
      muscleGroup: 'cardio',
      exerciseType: 'cardio',
      loadType: 'cardio',
      baseMet: 7.5,
      restMet: 1.8,
      defaultReps: 0,
      secPerRep: 0,
      defaultRestSec: 0,
      defaultLoadKg: 0,
      defaultDurationMin: 25,
      tip: '调好车座高度使踏到底时膝盖微屈，阻力与踏频结合更出汗'
    },
    {
      id: 'cardio_outdoor_cycling',
      name: '户外骑行',
      aliases: ['骑车', '公路车', '山地车', '骑行', 'hwqx', 'qx', 'cycling', 'bike'],
      muscleGroup: 'cardio',
      exerciseType: 'cardio',
      loadType: 'cardio',
      baseMet: 6.8,
      restMet: 1.7,
      defaultReps: 0,
      secPerRep: 0,
      defaultRestSec: 0,
      defaultLoadKg: 0,
      defaultDurationMin: 30,
      tip: '中等巡航速度约 16-20 km/h，兼顾心肺耐力与放松身心'
    },
    {
      id: 'cardio_rowing_machine',
      name: '划船机',
      aliases: ['风阻划船机', '水阻划船机', 'hcj', 'rowing', 'rower'],
      muscleGroup: 'cardio',
      exerciseType: 'cardio',
      loadType: 'cardio',
      baseMet: 7.0,
      restMet: 1.9,
      defaultReps: 0,
      secPerRep: 0,
      defaultRestSec: 0,
      defaultLoadKg: 0,
      defaultDurationMin: 15,
      tip: '发力顺序「腿蹬 → 髋倾 → 手拉」，回放反向进行，全身 80% 肌群参与'
    },
    {
      id: 'cardio_stair_climber',
      name: '爬楼机 / 登梯机',
      aliases: ['爬楼梯', '登阶机', '爬楼机', 'plj', 'dtj', 'stair climber', 'stairmaster'],
      muscleGroup: 'cardio',
      exerciseType: 'cardio',
      loadType: 'cardio',
      baseMet: 8.8,
      restMet: 2.0,
      defaultReps: 0,
      secPerRep: 0,
      defaultRestSec: 0,
      defaultLoadKg: 0,
      defaultDurationMin: 15,
      tip: '身体略前倾轻扶扶手勿趴靠，全脚掌发力兼顾翘臀与心肺'
    },
    {
      id: 'cardio_swimming',
      name: '游泳',
      aliases: ['自由泳', '蛙泳', '泳池', 'yy', 'swimming', 'swim'],
      muscleGroup: 'cardio',
      exerciseType: 'cardio',
      loadType: 'cardio',
      baseMet: 7.8,
      restMet: 1.8,
      defaultReps: 0,
      secPerRep: 0,
      defaultRestSec: 0,
      defaultLoadKg: 0,
      defaultDurationMin: 30,
      tip: '水浮力保护关节且全身散热耗能高，按实际连续游动时长记录'
    },
    {
      id: 'cardio_jump_rope',
      name: '跳绳',
      aliases: ['无绳跳绳', '花样跳绳', 'ts', 'jump rope', 'skipping'],
      muscleGroup: 'cardio',
      exerciseType: 'cardio',
      loadType: 'cardio',
      baseMet: 10.5,
      restMet: 2.2,
      defaultReps: 0,
      secPerRep: 0,
      defaultRestSec: 0,
      defaultLoadKg: 0,
      defaultDurationMin: 10,
      tip: '前脚掌轻快点地、手腕画小圈摇绳，单位时间燃脂天花板'
    },
    {
      id: 'cardio_hiit_circuit',
      name: 'HIIT 高强度间歇',
      aliases: ['HIIT', 'Tabata', '间歇燃脂', '操课', 'hiit', 'tabata', 'cardio circuit'],
      muscleGroup: 'cardio',
      exerciseType: 'cardio',
      loadType: 'cardio',
      baseMet: 9.2,
      restMet: 2.4,
      defaultReps: 0,
      secPerRep: 0,
      defaultRestSec: 0,
      defaultLoadKg: 0,
      defaultDurationMin: 15,
      tip: '高强度冲刺与短暂恢复交替，训后持续后燃效应显著'
    },
    {
      id: 'cardio_badminton',
      name: '羽毛球',
      aliases: ['打羽毛球', '球类', 'ymq', 'badminton'],
      muscleGroup: 'cardio',
      exerciseType: 'cardio',
      loadType: 'cardio',
      baseMet: 6.0,
      restMet: 1.8,
      defaultReps: 0,
      secPerRep: 0,
      defaultRestSec: 0,
      defaultLoadKg: 0,
      defaultDurationMin: 40,
      tip: '多方向急停启动与挥拍，乐趣与间歇燃脂兼得'
    },
    {
      id: 'cardio_basketball',
      name: '篮球',
      aliases: ['打篮球', '全场', '半场', 'lq', 'basketball'],
      muscleGroup: 'cardio',
      exerciseType: 'cardio',
      loadType: 'cardio',
      baseMet: 7.5,
      restMet: 2.0,
      defaultReps: 0,
      secPerRep: 0,
      defaultRestSec: 0,
      defaultLoadKg: 0,
      defaultDurationMin: 40,
      tip: '对抗跑跳结合，热身充分保护脚踝与膝关节'
    },
    {
      id: 'cardio_tennis',
      name: '网球',
      aliases: ['打网球', 'wq', 'tennis'],
      muscleGroup: 'cardio',
      exerciseType: 'cardio',
      loadType: 'cardio',
      baseMet: 7.3,
      restMet: 1.9,
      defaultReps: 0,
      secPerRep: 0,
      defaultRestSec: 0,
      defaultLoadKg: 0,
      defaultDurationMin: 45,
      tip: '单打对拉强度更高，可在微调中切换为「较高」强度'
    },
    {
      id: 'cardio_boxing',
      name: '拳击 / 搏击操',
      aliases: ['拳击', '打沙袋', '有氧搏击', 'qj', 'bjc', 'boxing', 'kickboxing'],
      muscleGroup: 'cardio',
      exerciseType: 'cardio',
      loadType: 'cardio',
      baseMet: 8.5,
      restMet: 2.2,
      defaultReps: 0,
      secPerRep: 0,
      defaultRestSec: 0,
      defaultLoadKg: 0,
      defaultDurationMin: 20,
      tip: '核心转髋发力出拳，减压同时高效提升心肺爆发'
    },
    {
      id: 'cardio_burpee',
      name: '波比跳',
      aliases: ['立卧撑跳', 'bbt', 'burpee', 'burpees'],
      muscleGroup: 'cardio',
      exerciseType: 'cardio',
      loadType: 'bodyweight',
      baseMet: 9.0,
      restMet: 2.8,
      defaultReps: 12,
      secPerRep: 3.5,
      defaultRestSec: 45,
      defaultLoadKg: 0,
      defaultDurationMin: 0,
      tip: '按组记录的高燃脂全身动作，落地屈膝缓冲保护关节'
    },
    {
      id: 'cardio_kettlebell_swing',
      name: '壶铃摇摆',
      aliases: ['壶铃摆荡', '壶铃', 'hlyb', 'hl', 'kettlebell swing', 'kb swing'],
      muscleGroup: 'cardio',
      exerciseType: 'cardio',
      loadType: 'weighted',
      baseMet: 8.8,
      restMet: 2.6,
      defaultReps: 15,
      secPerRep: 2.2,
      defaultRestSec: 45,
      defaultLoadKg: 12,
      defaultDurationMin: 0,
      tip: '依靠爆发力顶髋将壶铃荡起，而非用手臂硬抬'
    },
    {
      id: 'cardio_battle_rope',
      name: '战绳',
      aliases: ['甩战绳', 'zs', 'battle rope', 'battle ropes'],
      muscleGroup: 'cardio',
      exerciseType: 'cardio',
      loadType: 'timed',
      baseMet: 9.5,
      restMet: 2.8,
      defaultReps: 30,
      secPerRep: 1.0,
      defaultRestSec: 45,
      defaultLoadKg: 0,
      defaultDurationMin: 0,
      tip: '每组默认 30 秒，微蹲沉髋保持绳波连贯传递至锚点'
    },
    {
      id: 'cardio_jumping_jacks',
      name: '开合跳',
      aliases: ['星跳', '热身跳', 'kht', 'jumping jacks'],
      muscleGroup: 'cardio',
      exerciseType: 'cardio',
      loadType: 'bodyweight',
      baseMet: 8.0,
      restMet: 2.4,
      defaultReps: 30,
      secPerRep: 1.2,
      defaultRestSec: 30,
      defaultLoadKg: 0,
      defaultDurationMin: 0,
      tip: '居家快速拉升心率的经典自重间歇动作'
    },

    // ==================== 拉伸恢复 (mobility: 6) ====================
    {
      id: 'mobility_dynamic_warmup',
      name: '训前动态热身',
      aliases: ['热身', '动态拉伸', '激活', 'rs', 'dtrs', 'warmup', 'dynamic warmup'],
      muscleGroup: 'mobility',
      exerciseType: 'cardio',
      loadType: 'cardio',
      baseMet: 3.2,
      restMet: 1.5,
      defaultReps: 0,
      secPerRep: 0,
      defaultRestSec: 0,
      defaultLoadKg: 0,
      defaultDurationMin: 8,
      tip: '关节绕环、世界最伟大拉伸与目标肌群轻激活，显著降低受伤风险'
    },
    {
      id: 'mobility_static_stretch',
      name: '训后全身拉伸',
      aliases: ['拉伸', '静态拉伸', '放松', '冷身', 'ls', 'jtls', 'stretch', 'stretching'],
      muscleGroup: 'mobility',
      exerciseType: 'cardio',
      loadType: 'cardio',
      baseMet: 2.3,
      restMet: 1.3,
      defaultReps: 0,
      secPerRep: 0,
      defaultRestSec: 0,
      defaultLoadKg: 0,
      defaultDurationMin: 10,
      tip: '每个目标肌群保持深呼吸静态牵拉 20-30 秒，缓解训后紧绷'
    },
    {
      id: 'mobility_foam_roll',
      name: '泡沫轴筋膜放松',
      aliases: ['泡沫轴', '滚轴', '筋膜放松', 'pmz', 'jmfs', 'foam roll', 'foam rolling'],
      muscleGroup: 'mobility',
      exerciseType: 'cardio',
      loadType: 'cardio',
      baseMet: 2.2,
      restMet: 1.3,
      defaultReps: 0,
      secPerRep: 0,
      defaultRestSec: 0,
      defaultLoadKg: 0,
      defaultDurationMin: 10,
      tip: '缓慢滚动大腿外侧、小腿与上背，在酸痛点停留 15-20 秒呼吸放松'
    },
    {
      id: 'mobility_yoga',
      name: '瑜伽练习',
      aliases: ['瑜伽', '流瑜伽', '阴瑜伽', '舒缓瑜伽', 'yj', 'yoga'],
      muscleGroup: 'mobility',
      exerciseType: 'cardio',
      loadType: 'cardio',
      baseMet: 3.0,
      restMet: 1.4,
      defaultReps: 0,
      secPerRep: 0,
      defaultRestSec: 0,
      defaultLoadKg: 0,
      defaultDurationMin: 25,
      tip: '柔韧、平衡与呼吸合一；流瑜伽或阿斯汤加可将强度设为「较高」'
    },
    {
      id: 'mobility_pilates',
      name: '普拉提',
      aliases: ['垫上普拉提', '核心床', 'plt', 'pilates'],
      muscleGroup: 'mobility',
      exerciseType: 'cardio',
      loadType: 'cardio',
      baseMet: 3.5,
      restMet: 1.5,
      defaultReps: 0,
      secPerRep: 0,
      defaultRestSec: 0,
      defaultLoadKg: 0,
      defaultDurationMin: 25,
      tip: '强调脊柱排列、骨盆稳定与深层核心控制'
    },
    {
      id: 'mobility_thoracic_hip',
      name: '肩髋灵活度训练',
      aliases: ['灵活度', '胸椎灵活性', '开髋', '开肩', 'lhd', 'mobility'],
      muscleGroup: 'mobility',
      exerciseType: 'cardio',
      loadType: 'cardio',
      baseMet: 2.5,
      restMet: 1.4,
      defaultReps: 0,
      secPerRep: 0,
      defaultRestSec: 0,
      defaultLoadKg: 0,
      defaultDurationMin: 10,
      tip: '改善久坐含胸驼背与深蹲髋踝受限，提升长期动作质量'
    }
  ].map((ex) => Object.assign({ customKcalPerSet: null, isCustom: false }, ex));

  const STRENGTH_INTENSITY_PRESETS = {
    light: { baseMet: 3.8, restMet: 1.8, label: '轻松强度', description: '轻重量或孤立小肌群训练' },
    moderate: { baseMet: 5.0, restMet: 2.1, label: '中等强度', description: '常规器械与自由重量肌肥大训练' },
    vigorous: { baseMet: 6.2, restMet: 2.4, label: '较高强度', description: '大重量复合动作（深蹲/卧推/划船）' },
    max: { baseMet: 7.4, restMet: 2.7, label: '极高强度', description: '极限复合动作或高密度超级组' }
  };

  const CARDIO_INTENSITY_PRESETS = {
    light: { baseMet: 3.8, restMet: 1.5, label: '轻松强度', description: '快走、拉伸、舒缓瑜伽等低强度活动' },
    moderate: { baseMet: 6.5, restMet: 1.8, label: '中等强度', description: '爬坡走、椭圆机、慢跑或平稳骑行' },
    vigorous: { baseMet: 8.8, restMet: 2.2, label: '较高强度', description: '跑步、划船机、动感单车或游泳' },
    max: { baseMet: 11.0, restMet: 2.6, label: '极高强度', description: '高强度 HIIT、跳绳冲刺、波比跳或战绳' }
  };

  function getBuiltIn() {
    return BUILT_IN_EXERCISES.map((ex) => Object.assign({}, ex, {
      aliases: ex.aliases.slice()
    }));
  }

  function getAll(customExercises) {
    const builtIns = getBuiltIn();
    if (!Array.isArray(customExercises) || customExercises.length === 0) {
      return builtIns;
    }
    const map = new Map();
    const customs = [];
    for (let i = 0; i < customExercises.length; i++) {
      const c = customExercises[i];
      if (!c || !c.id) continue;
      const copy = Object.assign({ isCustom: true }, c, {
        aliases: Array.isArray(c.aliases) ? c.aliases.slice() : []
      });
      map.set(copy.id, copy);
      customs.push(copy);
    }
    const result = customs.slice();
    for (let i = 0; i < builtIns.length; i++) {
      if (!map.has(builtIns[i].id)) {
        result.push(builtIns[i]);
      }
    }
    return result;
  }

  function getById(id, customExercises) {
    if (!id) return null;
    const key = String(id);
    if (Array.isArray(customExercises)) {
      for (let i = 0; i < customExercises.length; i++) {
        if (customExercises[i] && customExercises[i].id === key) {
          return Object.assign({ isCustom: true }, customExercises[i], {
            aliases: Array.isArray(customExercises[i].aliases) ? customExercises[i].aliases.slice() : []
          });
        }
      }
    }
    for (let i = 0; i < BUILT_IN_EXERCISES.length; i++) {
      if (BUILT_IN_EXERCISES[i].id === key) {
        return Object.assign({}, BUILT_IN_EXERCISES[i], {
          aliases: BUILT_IN_EXERCISES[i].aliases.slice()
        });
      }
    }
    return null;
  }

  function _scoreMatch(ex, q, qCompact, muscleNames) {
    const name = String(ex.name || '').toLowerCase();
    const nameCompact = name.replace(/\s+/g, '');
    if (name === q || nameCompact === qCompact) return 100;
    if (name.indexOf(q) === 0 || nameCompact.indexOf(qCompact) === 0) return 90;
    if (name.indexOf(q) >= 0 || nameCompact.indexOf(qCompact) >= 0) return 80;

    const aliases = Array.isArray(ex.aliases) ? ex.aliases : [];
    let bestAlias = 0;
    for (let i = 0; i < aliases.length; i++) {
      const a = String(aliases[i] || '').toLowerCase();
      const aCompact = a.replace(/\s+/g, '');
      if (a === q || aCompact === qCompact) {
        bestAlias = Math.max(bestAlias, 85);
      } else if (a.indexOf(q) === 0 || aCompact.indexOf(qCompact) === 0) {
        bestAlias = Math.max(bestAlias, 72);
      } else if (a.indexOf(q) >= 0 || aCompact.indexOf(qCompact) >= 0) {
        bestAlias = Math.max(bestAlias, 62);
      }
    }
    if (bestAlias > 0) return bestAlias;

    const mgName = (muscleNames[ex.muscleGroup] || '').toLowerCase();
    if (mgName && (mgName.indexOf(q) >= 0 || mgName.indexOf(qCompact) >= 0)) {
      return 45;
    }

    const tip = String(ex.tip || '').toLowerCase();
    if (tip && tip.indexOf(q) >= 0) {
      return 25;
    }

    return 0;
  }

  function search(query, opts) {
    const options = opts && typeof opts === 'object' ? opts : {};
    const muscleGroup = options.muscleGroup && options.muscleGroup !== 'all' ? String(options.muscleGroup) : '';
    const exerciseType = options.exerciseType && options.exerciseType !== 'all' ? String(options.exerciseType) : '';
    const list = getAll(options.customExercises);

    const filtered = list.filter((ex) => {
      if (muscleGroup && ex.muscleGroup !== muscleGroup) return false;
      if (exerciseType && ex.exerciseType !== exerciseType) return false;
      return true;
    });

    const rawQ = String(query == null ? '' : query).trim().toLowerCase();
    if (!rawQ) {
      return filtered;
    }

    const qCompact = rawQ.replace(/\s+/g, '');
    const mgObj = (_models() && _models().MUSCLE_GROUPS) || {};
    const muscleNames = {};
    Object.keys(mgObj).forEach((k) => {
      muscleNames[k] = mgObj[k].name || '';
    });

    const scored = [];
    for (let i = 0; i < filtered.length; i++) {
      const ex = filtered[i];
      const score = _scoreMatch(ex, rawQ, qCompact, muscleNames);
      if (score > 0) {
        scored.push({ ex, score, index: i });
      }
    }

    scored.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.index - b.index;
    });

    return scored.map((entry) => entry.ex);
  }

  function getIntensityPresetMet(exerciseType, intensity) {
    const isCardio = exerciseType === 'cardio';
    const table = isCardio ? CARDIO_INTENSITY_PRESETS : STRENGTH_INTENSITY_PRESETS;
    const preset = table[intensity] || table.moderate;
    const result = {
      baseMet: preset.baseMet,
      restMet: preset.restMet,
      label: preset.label,
      description: preset.description
    };
    Object.defineProperty(result, 'valueOf', {
      value: function () {
        return this.baseMet;
      },
      enumerable: false
    });
    Object.defineProperty(result, 'toString', {
      value: function () {
        return String(this.baseMet);
      },
      enumerable: false
    });
    return result;
  }

  GroveFit.Catalog = {
    getBuiltIn,
    getAll,
    getById,
    search,
    getIntensityPresetMet
  };
})();
