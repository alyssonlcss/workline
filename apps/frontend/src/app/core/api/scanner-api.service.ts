// Copyright (c) 2026 Alysson Pinheiro. Todos os direitos reservados.
// Software proprietário e confidencial. Uso não autorizado é proibido.
import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';
import { SpotfireFilter } from '../../models/spotfire-catalog.model';

export interface ScannerDataDownloadResult {
  status: 'completed';
  jobId: string;
  sessionId?: string;
  reportTitle: string;
  updatedAt: string;
  files: Array<{
    analysisTab: string;
    tableTitle: string;
    fileName: string;
    filePath: string;
  }>;
  filters: SpotfireFilter[];
  availableTabs: string[];
  availableTables: string[];
  generatedReport?: {
    generatedAt: string;
    outputFiles: {
      jsonPath: string;
      markdownPath: string;
    };
  };
}

export interface ReportKpiTeamScore {
  team: string;
  rawValue: number;
  score: number;
}

export interface ReportKpiInsight {
  kpi: string;
  direction: 'higher-is-better' | 'lower-is-better';
  topTeams: Array<{ team: string; value: number }>;
  opportunityTeams: Array<{ team: string; value: number }>;
  scores: ReportKpiTeamScore[];
  average: number;
  metaTarget: number;
  /** Chart scaling config from backend KPI_THRESHOLDS — worst/best/direction/meta. */
  chartConfig?: { worst: number; best: number; direction: 'h' | 'l'; meta: number };
  dailyTrend?: Array<{ date: string; avgValue: number }>;
  dailyTrendByBase?: Array<{ base: string; teamType: string; trend: Array<{ date: string; avgValue: number }> }>;
  /** Per-team per-day counts for OS Dia (enables non-flat team lines in the analytic chart). */
  perTeamDailyData?: Array<{ team: string; dailyPoints: Array<{ date: string; value: number }> }>;
  evidenceAnalysis?: EficienciaTeamAnalysis[];
  tmeImpAnalysis?: TmeImpTeamAnalysis[];
  primeiroLoginAnalysis?: PrimeiroLoginTeamAnalysis[];
  primeiroDeslocAnalysis?: PrimeiroDeslocTeamAnalysis[];
  retornoBaseAnalysis?: RetornoBaseTeamAnalysis[];
  taskTimeAnalysis?: TaskTimeTeamAnalysis[];
  tmrSecundarioAnalysis?: TmrSecundarioTeamAnalysis[];
}
export type TmrSecundarioFlag = 'estouro_padrao' | 'tr_critico' | 'possivel_apontamento' | 'improdutiva_bt' | 'intervalo_no_reparo' | 'multi_equipe';
export interface TmrSecundarioCauseSummary {
  causa: string; count: number; avgTrMin: number; avgTempoPadraoMin?: number;
}
export interface TmrSecundarioOrderEvidence {
  nr_ordem: string; date_ref: string; classe: string; causa: string;
  tr_sec_min: number; tl_ordem_min?: number; tempo_padrao_min?: number;
  a_caminho?: string; no_local?: string; liberada?: string; inicio_intervalo?: string; fim_intervalo?: string; qtd_equipes?: number; is_improdutiva?: boolean;
  within_tempo_padrao?: boolean; day_tmr_min?: number; day_orders_count?: number;
  flags: TmrSecundarioFlag[]; alertTexts: Partial<Record<TmrSecundarioFlag, string>>;
}
export interface TmrSecundarioTeamAnalysis {
  team: string; tmrSecundarioValue: number; medianMin: number; metaTarget: number; gap: number;
  profile: 'outlier' | 'cronico' | 'complexidade'; workedDays: number; daysAboveMeta?: number; pctDaysAboveMeta?: number;
  totalSecondaryOrders: number; ordersAboveMeta: number; pctAboveMeta: number; ordersAboveTempoPadrao?: number; ordersWithinTempoPadraoHighTr?: number; outliersCount?: number; outliersPct?: number;
  topCauses: TmrSecundarioCauseSummary[]; flaggedOrders: TmrSecundarioOrderEvidence[]; marginalOrders?: TmrSecundarioOrderEvidence[];
  summary: { countEstouroPadrao: number; countTrCritico: number; countPossivelApontamento: number; countImprodutivaBt: number; countIntervaloNoReparo: number; countMultiEquipe: number };
}
export interface TaskTimeTeamAnalysis {
  team: string; taskTimePct: number; metaTarget: number; gap: number; workedDays: number;
  hdAvgMin: number; trProdAvgMin: number; tlAvgMin: number; trImpAvgMin: number; idleAvgMin: number;
  prodPct: number; tlPct: number; impPct: number; idlePct: number; prodOrders: number; impOrders: number;
  topImpCauses: Array<{ causa: string; count: number }>;
  idleBreakdown?: Array<{ label: string; minPerDay: number; pctOfIdle: number }>;
}

export interface ReportTeamMetric {
  team: string;
  records: number;
  tempPrepJornada: number;
  semOrdemJornada: number;
}

export interface ReportCrossedInsight {
  title: string;
  description: string;
  evidence: Array<Record<string, string | number>>;
}

export interface ReportActionPlanItem {
  priority: number; title: string; owner: 'Supervisor / Equipe' | 'Despacho (COI)' | 'Engenharia / Backoffice';
  severity: 'critico' | 'alto' | 'moderado'; recurrence?: string; pointsLost: number; impactKpis: string[]; diagnosis: string; action: string;
}
export interface ReportActionPlan {
  team: string; issues: string[]; recommendations: string[]; currentScore?: number; targetScore?: number;
  potentialGainPts?: number; rankPosition?: number; totalTeams?: number; primaryBottleneck?: string; items?: ReportActionPlanItem[];
  quickWinSummary?: string; peerBenchmark?: string; trendStatus?: 'improving' | 'worsening' | 'stable'; trendLabel?: string; weekdayPattern?: string;
}

export interface DespachoIncidence {
  team: string;
  teamType: string;
  dateRef: string;
  nrOrdem: string;
  start: string;
  startReason: string;
  end: string;
  durationMin: number;
  lastLiberada: string;
  intervalo: 'Sim' | 'Não';
}

export interface DespachoRangeInsight {
  rangeId: string;
  rangeStart: string;
  rangeEnd: string;
  averageSemOsMin: number;
  totalIncidences: number;
  mostAffectedProprias: string[];
  mostAffectedParceiras: string[];
  topIncidences: DespachoIncidence[];
}

export interface OsDiaOrderEvidence {
  source: string;
  date_ref?: string;
  nr_ordem: string;
  classe: string;
  causa: string;
  seq_index?: number;
  despachada: string;
  a_caminho: string;
  no_local: string;
  liberada: string;
  inicio_intervalo: string;
  fim_intervalo: string;
  prev_liberada?: string;
  prev_nr_ordem?: string;
  prev_despachada?: string;
  inicio_calendario?: string;
  log_in?: string;
  tr_ordem_min: number;
  tl_ordem_min: number;
  hd_total_min: number;
  hd_pct_tr: number;
  hd_pct_tl: number;
  global_avg_tl_min: number;
  global_avg_tr_min: number;
  tempo_padrao_min?: number;
  temp_prep_os_min?: number;
  sem_os_details?: Array<{
    type: 'inicio_jornada' | 'entre_ordens' | 'intervalo_deslocamento';
    min: number;
    from?: string;
    to?: string;
    global_avg_min?: number;
    above_avg_pct?: number;
    interval_discounted?: boolean;
    retorno_base_discounted?: number;
    retorno_base_used_row?: boolean;
    desp_anterior?: string;
    /** Pre-computed label (e.g. "Entre OS"). */
    label?: string;
    /** Pre-computed body text describing the detail. */
    body?: string;
  }>;
  sem_os_total_min?: number;
  retorno_excedente_min?: number;
  retorno_excedente_details?: {
    label: string;
    body: string;
    min: number;
  };
  flags: Array<'tr_excede_hd' | 'tl_excede_hd' | 'temp_prep_alto' | 'sem_os_alto' | 'inicio_jornada_alto' | 'desloc_intervalo_alto' | 'triagem_alto' | 'primeiro_desloc_alto' | 'retorno_excedente' | 'intervalo_por_ultimo'>;
  /** Pre-computed alert text keyed by flag code. */
  alertTexts?: Record<string, string>;
  /** True when TR exceeds the global average repair time AND exceeds the M300 standard time. */
  flag_temp_reparo_excedido?: boolean;
  /** Gap from fim_intervalo to despachada when > 10 min and not covered by sem_os_details. */
  entreOsAfterIntervalo?: { min: number; from: string; to: string };
  /**
   * When set, another OS with this nr_ordem was dispatched to the team BEFORE this OS.
   * Causes the segment label to change from '1º Despacho' to 'Despacho' and shows a warning flag.
   */
  nr_ordem_despacho_anterior?: string;
  /** Timestamp of that prior dispatch (raw CSV string, e.g. "24/05/2026 13:07:15"). */
  hora_despacho_anterior?: string;
  /** Duration in minutes from hora_despacho_anterior to despachada (the "triagem" window). */
  triagem_min?: number;
  /** Global average triagem_min across all rows with a prior dispatch conflict. */
  triagem_global_avg_min?: number;
  /** Total idle time: Início Cal. → A Caminho for 1ª OS; prev_liberada → A Caminho for others. */
  ocioso_min?: number;
  /** True if this is the last OS of the day. */
  is_last_os?: boolean;
}

export interface OsDiaTeamAnalysis {
  team: string;
  osDiaValue: number;
  metaTarget: number;
  gap: number;
  hdTotalMin: number;
  globalAvgTlMin: number;
  tempPrepTotalMin: number;
  semOrdemTotalMin: number;
  totalOrders: number;
  totalJornadas: number;
  idleDays: number;
  idleAvgMin: number;
  flaggedOrders: OsDiaOrderEvidence[];
  extraFlaggedOrders?: OsDiaOrderEvidence[];
  summary: {
    countTrExceeds: number;
    countTlExceeds: number;
    countTempPrepAlto: number;
    countSemOsAlto: number;
  };
  idleAnalysis?: {
    idleMin: number;
    idlePct: number;
    horasExtras?: number;
  };
}

export interface EficienciaOrderEvidence {
  nr_ordem: string;
  date_ref?: string;
  classe: string;
  causa: string;
  seq_index?: number;
  despachada: string;
  a_caminho: string;
  no_local: string;
  liberada: string;
  tl_ordem_min: number;
  tr_ordem_min: number;
  hd_total_min: number;
  hd_pct_tr: number;
  tempo_padrao_min?: number;
  global_avg_tr_min?: number;
  prev_liberada?: string;
  flags: Array<'deslocamento_curto' | 'tr_excede_hd' | 'tempo_padrao_vazio' | 'tr_muito_baixo'>;
  /** Pre-computed alert text keyed by flag code. */
  alertTexts?: Record<string, string>;
  /** True when TR exceeds the global average repair time AND exceeds the M300 standard time. */
  flag_temp_reparo_excedido?: boolean;
}

export interface EficienciaTeamAnalysis {
  team: string;
  eficienciaValue: number;
  averageEficiencia: number;
  avgDeslocamentoMin: number;
  avgExecucaoMin: number;
  avgTempoPadraoMin: number;
  globalAvgDeslocamentoMin: number;
  globalAvgExecucaoMin: number;
  analysisType: 'top_performer' | 'underperformer';
  flags: Array<'short_displacement'>;
  flaggedOrders: EficienciaOrderEvidence[];
  extraFlaggedOrders?: EficienciaOrderEvidence[];
  tempoPadraoVazioOrders: EficienciaOrderEvidence[];
  simulatedEficiencia?: number;
  summary: {
    totalOrders: number;
    countDeslocamentoCurto: number;
    countTrExcedeHd: number;
    countTempoPadraoVazio: number;
  };
}

export interface UtilizacaoOrderEvidence {
  nr_ordem: string;
  date_ref?: string;
  classe: string;
  causa: string;
  seq_index?: number;
  despachada: string;
  a_caminho: string;
  no_local: string;
  liberada: string;
  inicio_intervalo: string;
  fim_intervalo: string;
  prev_liberada?: string;
  prev_nr_ordem?: string;
  prev_despachada?: string;
  inicio_calendario?: string;
  log_in?: string;
  tr_ordem_min: number;
  tl_ordem_min: number;
  hd_total_min: number;
  hd_pct_tr: number;
  hd_pct_tl: number;
  tempo_padrao_min?: number;
  temp_prep_os_min?: number;
  sem_os_details?: Array<{
    type: 'inicio_jornada' | 'entre_ordens' | 'intervalo_deslocamento';
    min: number;
    from?: string;
    to?: string;
    interval_discounted?: boolean;
    retorno_base_discounted?: number;
    retorno_base_used_row?: boolean;
    desp_anterior?: string;
    /** Pre-computed label (e.g. "Entre OS"). */
    label?: string;
    /** Pre-computed body text describing the detail. */
    body?: string;
  }>;
  sem_os_total_min?: number;
  retorno_excedente_min?: number;
  retorno_excedente_details?: {
    label: string;
    body: string;
    min: number;
  };
  flags: Array<'temp_prep_alto' | 'sem_os_alto' | 'inicio_jornada_alto' | 'desloc_intervalo_alto' | 'tr_excede_hd' | 'triagem_alto' | 'primeiro_desloc_alto' | 'retorno_excedente' | 'calendario_errado'>;
  /** Pre-computed alert text keyed by flag code. */
  alertTexts?: Record<string, string>;
  /** Gap from fim_intervalo to despachada when > 10 min and not covered by sem_os_details. */
  entreOsAfterIntervalo?: { min: number; from: string; to: string };
  /**
   * When set, another OS (this nr_ordem) was dispatched to the team BEFORE this OS's
   * first 'A Caminho'. Segment label changes from '1º Despacho' to 'Despacho' and
   * a warning flag is shown in the evidence card / PDF.
   */
  nr_ordem_despacho_anterior?: string;
  /** Timestamp of that prior dispatch (raw CSV string, e.g. "24/05/2026 13:07:15"). */
  hora_despacho_anterior?: string;
  /** Duration in minutes from hora_despacho_anterior to despachada (the "triagem" window). */
  triagem_min?: number;
  /** Global average triagem_min across all rows with a prior dispatch conflict. */
  triagem_global_avg_min?: number;
  /** Total idle time: Início Cal. → A Caminho for 1ª OS; prev_liberada → A Caminho for others. */
  ocioso_min?: number;
  /** True if this is the last OS of the day. */
  is_last_os?: boolean;
}

export interface UtilizacaoTeamAnalysis {
  team: string;
  utilizacaoValue: number;
  metaTarget: number;
  gap: number;
  hdTotalMin: number;
  tempPrepTotalMin: number;
  semOrdemTotalMin: number;
  totalOrders: number;
  totalJornadas: number;
  idleDays: number;
  idleAvgMin: number;
  jornadasAbaixoMeta: number;
  flaggedOrders: UtilizacaoOrderEvidence[];
  extraFlaggedOrders?: UtilizacaoOrderEvidence[];
  summary: {
    countTempPrepAlto: number;
    countSemOsAlto: number;
  };
  idleAnalysis?: {
    idleMin: number;
    idlePct: number;
    horasExtras?: number;
  };
}

export interface TmeImpOrderEvidence {
  date_ref: string;
  nr_ordem: string;
  classe: string;
  causa: string;
  seq_index?: number;
  prev_liberada: string;
  despachada: string;
  a_caminho: string;
  no_local: string;
  liberada: string;
  tr_ordem_min: number;
  tl_ordem_min: number;
  tme_imp_min: number;
  team_avg_tme_min: number;
  global_avg_tme_min: number;
  flags: Array<'tme_muito_alto' | 'sem_deslocamento' | 'sem_execucao'>;
  /** Pre-computed alert text keyed by flag code. */
  alertTexts?: Record<string, string>;
}

export interface TmeImpTeamAnalysis {
  team: string;
  tmeImpValue: number;
  metaTarget: number;
  gap: number;
  avgTmeImpMin: number;
  globalAvgTmeImpMin: number;
  totalOrders: number;
  flaggedOrders: TmeImpOrderEvidence[];
  extraFlaggedOrders?: TmeImpOrderEvidence[];
  summary: {
    countTmeMuitoAlto: number;
    countSemDeslocamento: number;
    countSemExecucao: number;
  };
}

export interface PrimeiroLoginDayEvidence {
  date_ref: string;
  nr_ordem?: string;
  inicio_calendario: string;
  log_in_corrigido: string;
  despachada?: string;
  primeiro_login_min: number;
  team_avg_login_min: number;
  global_avg_login_min: number;
  flags: Array<'login_tardio' | 'login_muito_tardio'>;
  /** Pre-computed alert text keyed by flag code. */
  alertTexts?: Record<string, string>;
}

export interface PrimeiroLoginTeamAnalysis {
  team: string;
  primeiroLoginValue: number;
  metaTarget: number;
  gap: number;
  avgLoginMin: number;
  globalAvgLoginMin: number;
  totalDays: number;
  diasAcimaMetaCount: number;
  flaggedDays: PrimeiroLoginDayEvidence[];
  extraFlaggedDays?: PrimeiroLoginDayEvidence[];
  summary: {
    countLoginTardio: number;
    countLoginMuitoTardio: number;
  };
}

export interface PrimeiroDeslocDayEvidence {
  date_ref: string;
  nr_ordem: string;
  hora_primeiro_despacho: string;
  hora_primeiro_deslocamento: string;
  inicio_calendario: string;
  log_in_corrigido: string;
  primeiro_desloc_min: number;
  despacho_apos_inicio_min: number;
  login_atraso_min: number;
  team_avg_desloc_min: number;
  global_avg_desloc_min: number;
  is_primeira_os_jornada: boolean;
  /**
   * When set, indicates that another OS (this nr_ordem) was dispatched to the team
   * BEFORE the first 'A Caminho'. The timeline label changes from '1º Despacho' to 'Despacho'
   * and a warning flag is shown in the evidence card / PDF.
   */
  nr_ordem_despacho_anterior?: string;
  /** Timestamp of that prior dispatch (raw CSV string, e.g. "24/05/2026 13:07:15"). */
  hora_despacho_anterior?: string;
  /** Despachada timestamp of the primary (first 'A Caminho') OS. */
  despachada?: string;
  flags: Array<'desloc_lento' | 'desloc_muito_lento' | 'sem_desloc_registrado' | 'despacho_tardio' | 'triagem_alto'>;
  /** Pre-computed alert text keyed by flag code. */
  alertTexts?: Record<string, string>;
  /** Duration in minutes from hora_despacho_anterior to despachada (the "Desp. Prioritário" window). */
  triagem_min?: number;
  /** Global average triagem_min across all rows with a prior dispatch conflict. */
  triagem_global_avg_min?: number;
}

export interface PrimeiroDeslocTeamAnalysis {
  team: string;
  primeiroDeslocValue: number;
  metaTarget: number;
  gap: number;
  avgDeslocMin: number;
  globalAvgDeslocMin: number;
  totalDays: number;
  diasAcimaMetaCount: number;
  flaggedDays: PrimeiroDeslocDayEvidence[];
  extraFlaggedDays?: PrimeiroDeslocDayEvidence[];
  summary: {
    countDeslocLento: number;
    countDeslocMuitoLento: number;
    countSemDeslocRegistrado: number;
    countDespachoTardio: number;
    countLoginAtrasado: number;
  };
}

export interface RetornoBaseDayEvidence {
  date_ref: string;
  nr_ordem?: string;
  classe?: string;
  causa?: string;
  retorno_base_min: number;
  team_avg_retorno_min: number;
  global_avg_retorno_min: number;
  no_local?: string;
  liberada?: string;
  hora_ultima_ordem: string;
  log_off_corrigido: string;
  fim_calendario?: string;
  inicio_intervalo?: string;
  fim_intervalo?: string;
  true_retorno_min?: number;
  flags: Array<'retorno_alto' | 'retorno_muito_alto' | 'intervalo_por_ultimo'>;
  /** Pre-computed alert text keyed by flag code. */
  alertTexts?: Record<string, string>;
}

export interface RetornoBaseTeamAnalysis {
  team: string;
  retornoBaseValue: number;
  metaTarget: number;
  gap: number;
  avgRetornoMin: number;
  globalAvgRetornoMin: number;
  totalDays: number;
  diasAcimaMetaCount: number;
  flaggedDays: RetornoBaseDayEvidence[];
  extraFlaggedDays?: RetornoBaseDayEvidence[];
  summary: {
    countRetornoAlto: number;
    countRetornoMuitoAlto: number;
  };
}

export interface TeamKpiScorecard {
  team: string;
  classificacao?: number;
  diasTrabalhados?: number;
  kpis: { osDia?: number; eficiencia?: number; utilizacao?: number; taskTime?: number; tmrSecundario?: number; tmeImp?: number; primeiroLogin?: number; primeiroDesloc?: number; retornoBase?: number };
  kpiStatus: { osDia?: 'above' | 'below'; eficiencia?: 'above' | 'below'; utilizacao?: 'above' | 'below'; taskTime?: 'above' | 'below'; tmrSecundario?: 'above' | 'below'; tmeImp?: 'above' | 'below'; primeiroLogin?: 'above' | 'below'; primeiroDesloc?: 'above' | 'below'; retornoBase?: 'above' | 'below' };
  kpiPoints?: { osDia?: number; eficiencia?: number; utilizacao?: number; taskTime?: number; tmrSecundario?: number; tmeImp?: number; primeiroLogin?: number; primeiroDesloc?: number; retornoBase?: number };
  score: number;
  targetScore?: number;
  maxScore?: number;
  kpisHit?: number;
  totalKpis?: number;
  kpisBelowMeta: number;
}

export interface ExecutiveSummary {
  periodDays: number;
  totalTeams: number;
  teamsBelowMetaCount: number;
  kpiAlerts: Array<{
    kpi: string;
    teamsBelowMeta: number;
    worst: { team: string; value: number };
    meta: number;
  }>;
  topActionIssues: string[];
  idleHighlight: string | null;
  retornoBaseAlertCount: number;
  tmeImpAlertCount: number;
}

export interface TeamRecurrentWarning {
  team: string; diasTrab: number; totalOrders: number;
  score?: number; targetScore?: number; pointsLostTotal?: number; severity?: 'critico' | 'alto' | 'ajuste_fino';
  trendStatus?: 'improving' | 'worsening' | 'stable'; trendLabel?: string; weekdayPattern?: string; directAction?: string; highRetornoLastOrders?: string[];
  desvios: Array<{ name: string; priority: number; avgMin: number; count: number; globalAvg: number; limitMin?: number; owner?: 'Supervisor' | 'COI' | 'Backoffice'; pointsLost?: number; detailTag?: string; probableCause?: string }>;
  entreOs?: { count: number; distinctDaysCount: number; avgMin: number; globalAvg: number; sumOver15Min: number; limitMin?: number };
}

export interface ExcessiveImpWarning {
  team: string; polo: string; base: string; teamType: string;
  totalOrders: number; impOrders: number; pctImp: number; basePctImp: number; poloPctImp: number; avgTmeImp: number;
  wastedTotalMin?: number; wastedMinPerDay?: number; deltaBasePp?: number;
  originProfile?: 'triagem_coi' | 'liberacao_campo' | 'misto'; originLabel?: string; directAction?: string;
  topCauses: Array<{ causa: string; count: number; avgTmeImp: number }>;
}

// ── External Incidence Integration (isolated from M300/Spotfire) ──

export interface ExternalIncidencePayload {
  incidencia: string;
  latitude?: number | null;
  longitude?: number | null;
  nivelTensao?: string | null;
  cumpreRegrasOuro?: boolean | string | null;
  observacao?: string | null;
  status?: string | null;
  causa?: string | null;
  alimentador?: string | null;
  dataAbertura?: string | null;
  dataPrevisao?: string | null;
  qtdClientesAfetados?: number | null;
  municipio?: string | null;
  bairro?: string | null;
  conjunto?: string | null;
}

export interface IncidenceTag {
  type?: string;
  label: string;
  color: string;
}

export interface IncidenceFlag {
  type?: string;
  label?: string;
  emoji?: string;
  html: string;
  plainText: string;
  href?: string;
  color?: string;
}

export interface EnrichedIncidence {
  incidenceNumber: string;
  raw: ExternalIncidencePayload;
  locationLabel: string | null;
  estimatedReturnMin: number | null;
  nearestBaseName: string | null;
  mapsUrl: string | null;
  tags: IncidenceTag[];
  flags: IncidenceFlag[];
  status: 'enriched' | 'not_found' | 'error';
  errorMessage?: string;
  lat?: number | null;
  lon?: number | null;
  baseLat?: number | null;
  baseLon?: number | null;
  isEstimatedLoc?: boolean;
  locMarginKm?: number;
}

export interface EventualTeamSummary { team: string; diasTrabalhados: number; totalOrders: number }
export interface GeneratedReport {
  generatedAt: string;
  filtersApplied: {
    bases: string[]; teams?: string[];
    teamTypes: string[];
    includeExtraTags: boolean;
    extraTags: string[];
  };
  totals: {
    teams: number;
    deslocamentos: number;
    desviosRows: number;
  };
  kpis: ReportKpiInsight[];
  deviations: {
    mostRecurring: Array<{ category: string; occurrences: number }>;
    teamBreakdown: Array<{ team: string; deviations: string[] }>;
  };
  executiveSummary: ExecutiveSummary;
  teamScorecard: TeamKpiScorecard[];
  eventualTeams?: EventualTeamSummary[];
  eligibilityMeta?: { minPct: number; minDaysRequired: number; periodDays: number };
  recurrentWarnings?: TeamRecurrentWarning[];
  specialAnalysis: {
    tempPrepAndSemOs: ReportTeamMetric[];
    crossedInsights: ReportCrossedInsight[];
    actionPlan: ReportActionPlan[];
    osDiaAnalysis: OsDiaTeamAnalysis[];
    utilizacaoAnalysis: UtilizacaoTeamAnalysis[];
    tmeImpAnalysis: TmeImpTeamAnalysis[];
    primeiroLoginAnalysis: PrimeiroLoginTeamAnalysis[];
    primeiroDeslocAnalysis: PrimeiroDeslocTeamAnalysis[];
    retornoBaseAnalysis: RetornoBaseTeamAnalysis[];
    despachoAnalysis?: DespachoRangeInsight[];
  };
  excessiveImpWarnings?: ExcessiveImpWarning[];

  outputFiles: {
    jsonPath: string;
    markdownPath: string;
  };
  /** Pre-computed flag metadata for rendering (labels keyed by flag code). */
  flagMeta?: {
    labels: Record<string, string>;
  };
  /** Actual date range found in the Data Referência column of the downloaded file (DD/MM/YYYY). */
  dataDateRange?: { min: string; max: string } | null;
  availableDates: string[];
}

export interface ScannerReportGenerateResult {
  status: 'completed';
  generatedReport: GeneratedReport;
}

export interface ScannerJob {
  id: string;
  status: 'queued' | 'running' | 'completed' | 'failed';
  createdAt: string;
  updatedAt: string;
  request: {
    analysisTab?: string;
    reportTitle: string;
    tableTitle?: string;
    selectedFilters?: SpotfireFilter[];
  };
  filters: SpotfireFilter[];
  availableTabs: string[];
  availableTables: string[];
  exportFilePath?: string;
  errorMessage?: string;
}

export interface DataDownloadCallbacks {
  onProgress?: (message: string) => void;
  onResult?: (result: ScannerDataDownloadResult) => void;
  onError?: (error: string) => void;
}

export interface BasesConfig {
  extraTeamTags?: string[];
  incidenceDetailUrlTemplate?: string;
  polos: Array<{
    name: string;
    matchType: 'direct_prefix' | 'infix_type_with_base_prefix';
    typeIdentifiers?: { propria: string[]; parceira: string[] };
    bases: Array<{
      name: string;
      propria?: { prefixes?: string[]; localBase?: { city?: string; place?: string[] } };
      parceira?: { prefixes?: string[]; localBase?: { city?: string; place?: string[] } };
      prefixes?: string[];
    }>;
  }>;
}

@Injectable({ providedIn: 'root' })
export class ScannerApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiBaseUrl;

  public getNominatimCache(): Observable<Record<string, any>> {
    return this.http.get<Record<string, any>>(`${this.baseUrl}/geocoding/database-nominatim-openstreetmap`);
  }

  public updateNominatimCache(key: string, value: any): Observable<{ success: boolean }> {
    return this.http.post<{ success: boolean }>(`${this.baseUrl}/geocoding/database-nominatim-openstreetmap`, { key, value });
  }

  public getOsrmCache(): Observable<Record<string, number | null>> {
    return this.http.get<Record<string, number | null>>(`${this.baseUrl}/geocoding/database-router-osrm`);
  }

  public updateOsrmCache(key: string, value: number | null): Observable<{ success: boolean }> {
    return this.http.post<{ success: boolean }>(`${this.baseUrl}/geocoding/database-router-osrm`, { key, value });
  }

  public startExecution(payload: {
    analysisTab?: string;
    reportTitle?: string;
    tableTitle?: string;
    selectedFilters?: SpotfireFilter[];
  }): Observable<ScannerJob> {
    return this.http.post<ScannerJob>(`${this.baseUrl}/scanner/executions`, payload);
  }

  public getExecution(jobId: string): Observable<ScannerJob> {
    return this.http.get<ScannerJob>(`${this.baseUrl}/scanner/executions/${jobId}`);
  }

  public dataDownload(payload: {
    reportTitle?: string;
    selectedFilters?: SpotfireFilter[];
    periodSelection?: {
      year?: string[];
      month?: string[];
      dayRange?: {
        min: number;
        max: number;
      };
    };
    userCredentials?: {
      username?: string;
      password?: string;
    };
  }): Observable<ScannerDataDownloadResult> {
    return this.http.post<ScannerDataDownloadResult>(`${this.baseUrl}/scanner/data-download`, payload);
  }

  public async dataDownloadWithProgress(
    payload: {
      reportTitle?: string;
      selectedFilters?: SpotfireFilter[];
      periodSelection?: {
        year?: string[];
        month?: string[];
        dayRange?: { min: number; max: number };
      };
      userCredentials?: {
        username?: string;
        password?: string;
      };
    },
    callbacks: DataDownloadCallbacks,
    signal?: AbortSignal,
  ): Promise<void> {
    const response = await fetch(`${this.baseUrl}/scanner/data-download`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal,
    });

    if (!response.ok || !response.body) {
      callbacks.onError?.(`HTTP ${response.status}`);
      return;
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';

      let currentEvent = '';

      for (const line of lines) {
        if (line.startsWith('event: ')) {
          currentEvent = line.slice(7).trim();
        } else if (line.startsWith('data: ')) {
          const data = line.slice(6);

          try {
            const parsed = JSON.parse(data);

            if (currentEvent === 'progress') {
              callbacks.onProgress?.(parsed.message);
            } else if (currentEvent === 'result') {
              callbacks.onResult?.(parsed as ScannerDataDownloadResult);
            } else if (currentEvent === 'error') {
              callbacks.onError?.(parsed.message);
            }
          } catch {
            // ignore malformed JSON
          }

          currentEvent = '';
        }
      }
    }
  }

  public generateReport(payload: {
    jobId?: string;
    reportFilters?: {
      bases?: string[];
      teamTypes?: Array<'propria' | 'parceira'>;
      teams?: string[];
      includeExtraTags?: boolean;
      dates?: string[];
    };
  }): Observable<ScannerReportGenerateResult> {
    return this.http.post<ScannerReportGenerateResult>(`${this.baseUrl}/scanner/reports/generate`, payload);
  }

  /** Gera dados filtrados por base/tipo/equipe sem sobrescrever o relatório salvo. */
  public exportData(payload: {
    jobId?: string;
    reportFilters: {
      bases: string[];
      teamTypes: Array<'propria' | 'parceira'>;
      teams?: string[];
      dates?: string[];
    };
  }): Observable<ScannerReportGenerateResult> {
    return this.http.post<ScannerReportGenerateResult>(`${this.baseUrl}/scanner/reports/export-data`, payload);
  }

  /**
   * Apaga os PDFs gerados anteriormente de um tipo (atual/proprias/parceiras) da pasta Downloads.
   * O backend localiza arquivos com prefixo ScannerAnalytics_{Tipo}_ e os remove.
   */
  public cleanupExports(type: 'atual' | 'proprias' | 'parceiras' | 'all'): Observable<{ deleted: number; files: string[] }> {
    return this.http.post<{ deleted: number; files: string[] }>(`${this.baseUrl}/export/cleanup`, { type });
  }

  public getTeams(jobId?: string): Observable<{ teams: string[] }> {
    const params = jobId ? `?jobId=${jobId}` : '';
    return this.http.get<{ teams: string[] }>(`${this.baseUrl}/scanner/reports/teams${params}`);
  }

  public getExportDownloadUrl(jobId: string): string {
    return `${this.baseUrl}/scanner/executions/${jobId}/export`;
  }

  public getBasesConfig(): Observable<BasesConfig> {
    return this.http.get<BasesConfig>(`${this.baseUrl}/scanner/config/bases`);
  }

  // ── External Incidence Integration (isolated from M300/Spotfire) ──

  public verifyIncidenceToken(): Observable<{ ready: boolean; hasToken: boolean; length?: number; error?: string }> {
    return this.http.get<{ ready: boolean; hasToken: boolean; length?: number; error?: string }>(`${this.baseUrl}/incidence/verify-token`);
  }

  public getIncidencias(dataInicio: string, dataFim: string, polos: string[]): Observable<ExternalIncidencePayload[]> {
    const params = new HttpParams()
      .set('dataInicio', dataInicio)
      .set('dataFim', dataFim)
      .set('polos', polos.join(','));
    return this.http.get<ExternalIncidencePayload[]>(`${this.baseUrl}/incidence/get-incidencias`, { params });
  }
}
