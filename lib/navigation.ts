export const navigationGroups=[
  {number:'01',id:'today',title:'总览',links:[{id:'overview',label:'核心指标'},{id:'overview-trend',label:'成交与资金联动'},{id:'overview-table',label:'成交ETF融资同日表'},{id:'overview-periods',label:'宽基ETF多周期'}]},
  {number:'02',id:'market',title:'市场',links:[{id:'market-depth',label:'市场成交额分布'},{id:'market-trends',label:'成交额趋势对比'},{id:'rolling-trend',label:'20日累计趋势'}]},
  {number:'03',id:'etf',title:'ETF资金流',links:[{id:'etf-basket',label:'宽基资金趋势'},{id:'basket-scale',label:'基金总规模'},{id:'basket-comparison',label:'指数与多周期对比'},{id:'basket-table',label:'ETF明细与数据表'},{id:'basket-matrix',label:'逐日指数矩阵'},{id:'etf-inflows',label:'资金净流入前20 ETF'}]},
  {number:'04',id:'finance',title:'融资杠杆',links:[{id:'margin',label:'融资余额与参与强度'},{id:'margin-trends',label:'融资规模与净买入趋势'}]},
  {number:'05',id:'resources',title:'解读与下载',links:[{id:'reference',label:'指标解读参考'},{id:'margin-reference',label:'04 · 融资阶梯参考'},{id:'guide-etf-basket',label:'05 · 宽基ETF申赎参考'},{id:'history',label:'近期交易日与下载'},{id:'quote-library',label:'投资观点库下载'}]},
] as const;
export type WorkspaceView=typeof navigationGroups[number]['id'];
export function viewForAnchor(id:string):WorkspaceView|undefined {
  if(['basket-details','basket-periods','basket-trend'].includes(id))return 'etf';
  if(id==='rolling')return 'today';
  if(['trends','market-trends','rolling-trend'].includes(id))return 'market';
  if(id==='margin-method'||id==='data-method'||id.startsWith('guide-'))return 'resources';
  return navigationGroups.find(g=>g.id===id||g.links.some(l=>l.id===id))?.id;
}
