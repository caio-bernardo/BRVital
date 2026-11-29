import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { defaultRulesPath, evaluate, loadRules } from './triage.js';

const alerts = [
  ['dor_peito', 'alerta_peito', 'dor_peito_irradiada', 'cardiologia'],
  ['falta_ar', 'alerta_respiracao', 'insuficiencia_respiratoria', 'pneumologia'],
  ['febre', 'alerta_febre', 'febre_com_sinais_neurologicos', null],
  ['dor_abdominal', 'alerta_abdome', 'abdome_agudo_ou_sangramento', 'cirurgia-geral'],
  ['dor_cabeca', 'alerta_cabeca', 'cefaleia_subita_ou_deficit', 'neurologia'],
  ['trauma', 'alerta_trauma', 'hemorragia_ou_perda_de_consciencia', 'ortopedia'],
] as const;

describe('regras de pré-triagem de adultos', () => {
  it('começa pelo sexo e ramifica perguntas objetivas pela queixa', async () => {
    const rules = await loadRules(defaultRulesPath);
    expect(evaluate(rules, {})).toMatchObject({ nextQuestion: { id: 'sex' }, progress: { answered: 0, total: 4 }, synthetic: true });
    const answers = { sex: 'masculino', comorbidities: ['nenhuma'], pain: 'nao', complaint: 'dor_peito' };
    expect(evaluate(rules, answers)).toMatchObject({ nextQuestion: { id: 'alerta_peito' }, progress: { answered: 4, total: 6 } });
    expect(evaluate(rules, { ...answers, complaint: 'trauma' })).toMatchObject({ nextQuestion: { id: 'alerta_trauma' } });
    expect(evaluate(rules, { ...answers, alerta_peito: 'nao', peito_recente: 'nao' })).toMatchObject({ nextQuestion: null, outcome: 'REPORT_READY', urgencyLevel: 5, redFlags: [], specialties: ['clinica-geral', 'cardiologia'] });
    expect(evaluate(rules, { ...answers, complaint: 'febre', alerta_febre: 'nao', febre_alta: 'nao' })).toMatchObject({ outcome: 'REPORT_READY', urgencyLevel: 5, specialties: ['clinica-geral'] });
  });
  it.each(alerts)('queixa %s: %s encerra as perguntas com urgência máxima e mantém a especialidade', async (complaint, questionId, flag, specialty) => {
    const rules = await loadRules(defaultRulesPath);
    // ADR 0003: o alerta não interrompe o fluxo; gera laudo de urgência 1 que segue para recomendação e senha.
    expect(evaluate(rules, { sex: 'feminino', comorbidities: ['nenhuma'], pain: 'muita', complaint, [questionId]: 'sim' })).toMatchObject({
      nextQuestion: null, outcome: 'REPORT_READY', urgencyLevel: 1, redFlags: [flag],
      specialties: ['clinica-geral', ...(specialty ? [specialty] : [])],
    });
    expect(evaluate(rules, { [questionId]: 'sim' })).toMatchObject({ nextQuestion: null, outcome: 'REPORT_READY', urgencyLevel: 1, redFlags: [flag], specialties: ['clinica-geral'] });
  });
  it('os casos de teste cobrem todos os sinais de alerta e todas as queixas do YAML', async () => {
    const rules = await loadRules(defaultRulesPath);
    expect(rules.decisions.flatMap(decision => decision.redFlag ?? []).sort()).toEqual(alerts.map(alert => alert[2]).sort());
    expect(rules.questions.find(question => question.id === 'complaint')!.options.map(option => option.value).sort()).toEqual(alerts.map(alert => alert[0]).sort());
  });

  it('eleva só um nível por críticos ausentes ou duvidosos e explica a precaução', async () => {
    const rules = await loadRules(defaultRulesPath);
    const base = { sex: 'feminino', comorbidities: ['hipertensao'], pain: 'nao', complaint: 'febre' };
    expect(evaluate(rules, base)).toMatchObject({ urgencyLevel: 3 });
    const uncertain = evaluate(rules, { ...base, alerta_febre: 'desconhecido', febre_alta: 'desconhecido' });
    expect(uncertain).toMatchObject({ urgencyLevel: 3, outcome: 'REPORT_READY', nextQuestion: null });
    expect(uncertain.explanation).toContain('Precaução: discriminador crítico ausente ou desconhecido; urgência elevada uma única vez.');
    expect(evaluate(rules, { ...base, alerta_febre: 'nao', febre_alta: 'nao' })).toMatchObject({ urgencyLevel: 4 });
    expect(evaluate(rules, { ...base, alerta_febre: 'nao', febre_alta: 'sim' })).toMatchObject({ urgencyLevel: 3, redFlags: [], outcome: 'REPORT_READY' });
    expect(evaluate(rules, { ...base, pain: 'muita', complaint: 'falta_ar', alerta_respiracao: 'nao', ar_repouso: 'sim' })).toMatchObject({ urgencyLevel: 2 });
    expect(evaluate(rules, { ...base, comorbidities: ['nenhuma'], pain: 'pouca', alerta_febre: 'nao', febre_alta: 'nao' })).toMatchObject({ urgencyLevel: 4 });
  });

  it.each([
    { inexistente: 'sim' }, { sex: 'invalido' }, { sex: ['masculino'] },
    { comorbidities: [] }, { comorbidities: ['diabetes', 'diabetes'] },
    { comorbidities: ['desconhecido_invalido'] }, { sex: null },
  ])('rejeita resposta inválida sem gerar laudo: %j', async answers => {
    const rules = await loadRules(defaultRulesPath);
    expect(() => evaluate(rules, answers as never)).toThrow(/Resposta inválida/);
  });

  it('gera hash canônico das regras, respostas estruturadas e resultado sem depender da ordem', async () => {
    const rules = await loadRules(defaultRulesPath);
    const a = evaluate(rules, { sex: 'masculino', comorbidities: ['diabetes', 'hipertensao'] });
    const b = evaluate(rules, { comorbidities: ['hipertensao', 'diabetes'], sex: 'masculino' });
    expect(a.contentHash).toBe(b.contentHash);
    expect(a.contentHash).toMatch(/^[a-f0-9]{64}$/);
    expect(evaluate(rules, { sex: 'nao_informado', comorbidities: ['diabetes', 'hipertensao'] }).contentHash).not.toBe(a.contentHash);
    expect(evaluate({ ...rules, baseUrgency: 2 }, { sex: 'masculino', comorbidities: ['diabetes', 'hipertensao'] }).contentHash).not.toBe(a.contentHash);
    const directory = await mkdtemp(join(tmpdir(), 'brvital-regras-'));
    try {
      const path = join(directory, 'rules.yaml');
      await writeFile(path, `${await readFile(defaultRulesPath, 'utf8')}\n# Conteúdo alterado\n`);
      const changed = await loadRules(path);
      expect(changed.contentHash).not.toBe(rules.contentHash);
      expect(evaluate(changed, { sex: 'masculino', comorbidities: ['diabetes', 'hipertensao'] }).contentHash).not.toBe(a.contentHash);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it.each([
    ['produção', 'synthetic: true', 'synthetic: false'],
    ['versão ausente', 'version: adulto-geral-0.3.0', 'version: 1'],
    ['campo inesperado', 'synthetic: true', 'synthetic: true\naprovado: true'],
    ['urgência fora da escala', 'baseUrgency: 5', 'baseUrgency: 6'],
    ['YAML malformado', 'synthetic: true', 'synthetic: ['],
    ['perguntas duplicadas', 'id: alerta_febre', 'id: alerta_peito'],
    ['opções duplicadas', 'value: masculino', 'value: feminino'],
    ['condição inexistente', 'questionId: complaint', 'questionId: inexistente'],
    ['valor da condição inexistente', 'values: [dor_peito] }', 'values: [inexistente] }'],
    ['dependência futura', 'when: { questionId: complaint, values: [dor_peito] }', 'when: { questionId: trauma_movimento, values: [sim] }'],
    ['decisão inexistente', 'questionId: pain', 'questionId: inexistente'],
    ['valor da decisão inexistente', 'values: [muita]', 'values: [inexistente]'],
    ['crítico sem opção de dúvida', 'value: desconhecido', 'value: ignorado'],
    ['crítico multisseleção', 'id: alerta_peito', 'id: alerta_peito\n    multiple: true'],
    ['alarme com urgência contraditória', 'redFlag: dor_peito_irradiada\n    urgency: 1', 'redFlag: dor_peito_irradiada\n    urgency: 4'],
  ])('rejeita esquema inseguro: %s', async (_name, before, after) => {
    const directory = await mkdtemp(join(tmpdir(), 'brvital-invalido-'));
    try {
      const path = join(directory, 'rules.yaml');
      await writeFile(path, (await readFile(defaultRulesPath, 'utf8')).replaceAll(before, after));
      await expect(loadRules(path)).rejects.toThrow();
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it('carrega YAML versionado sem atribuir aprovação clínica', async () => {
    const rules = await loadRules(defaultRulesPath);
    expect(rules).toMatchObject({ synthetic: true, version: 'adulto-geral-0.3.0' });
    expect(rules.disclaimer).toContain('classificação feita pelo hospital sempre prevalece');
    expect(rules.contentHash).toMatch(/^[a-f0-9]{64}$/);
  });
});
