import { describe, expect, it } from 'vitest';
import { DEFAULT_ACADEMIC_CONFIG } from '../src/domain/academic';
import {
  eduCoursesToDrafts,
  parseEduScriptResult,
  parseGenericEduHtml,
  validateEduManifest,
} from '../src/domain/eduImport';
import { markDuplicates } from '../src/domain/importer';
import { createQuest } from '../src/domain/quests';
import { getAllEduAdapters, resolveEduAdapter } from '../src/registries/eduAdapterRegistry';

describe('edu import domain engine', () => {
  it('parses generic Chinese university HTML timetable with rowspan, multi-course cells, weeks, teacher and room', () => {
    const html = `
      <table class="timetable">
        <thead>
          <tr>
            <th>节次</th>
            <th>星期一</th>
            <th>星期二</th>
            <th>星期三</th>
            <th>星期四</th>
            <th>星期五</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>1-2节</td>
            <td rowspan="1">
              高等数学<br/>
              3-12(周)<br/>
              张教授<br/>
              教一105
            </td>
            <td></td>
            <td>
              大学英语<br/>
              1-16(单周)<br/>
              李老师<br/>
              综合楼302
              <hr/>
              线性代数<br/>
              2-16(双周)<br/>
              王老师<br/>
              A204
            </td>
            <td></td>
            <td></td>
          </tr>
          <tr>
            <td>3</td>
            <td></td>
            <td rowspan="2">
              <div>数据结构实验</div>
              <div>4,8,12周</div>
              <div>实验楼501</div>
            </td>
            <td></td>
            <td></td>
            <td></td>
          </tr>
          <tr>
            <td>4</td>
            <td></td>
            <td></td>
            <td></td>
            <td></td>
          </tr>
        </tbody>
      </table>
    `;

    const res = parseGenericEduHtml(html, 'https://jw.example.edu.cn/schedule');
    expect(res.ok).toBe(true);
    expect(res.adapterId).toBe('generic-table');
    expect(res.courses).toHaveLength(4);

    const math = res.courses.find((c) => c.name === '高等数学')!;
    expect(math.day).toBe(1);
    expect(math.startPeriod).toBe(1);
    expect(math.endPeriod).toBe(2);
    expect(math.weeks).toEqual([3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(math.teacher).toBe('张教授');
    expect(math.location).toBe('教一105');

    const eng = res.courses.find((c) => c.name === '大学英语')!;
    expect(eng.day).toBe(3);
    expect(eng.weeks).toEqual([1, 3, 5, 7, 9, 11, 13, 15]);
    expect(eng.location).toBe('综合楼302');

    const la = res.courses.find((c) => c.name === '线性代数')!;
    expect(la.day).toBe(3);
    expect(la.weeks).toEqual([2, 4, 6, 8, 10, 12, 14, 16]);
    expect(la.location).toBe('A204');

    const lab = res.courses.find((c) => c.name === '数据结构实验')!;
    expect(lab.day).toBe(2);
    expect(lab.startPeriod).toBe(3);
    expect(lab.endPeriod).toBe(4);
    expect(lab.weeks).toEqual([4, 8, 12]);
    expect(lab.location).toBe('实验楼501');

    // Convert to ImportDraftItem using configured period slots and verify duplicate detection
    const drafts = eduCoursesToDrafts(res.courses, DEFAULT_ACADEMIC_CONFIG.periodSlots);
    const mathDraft = drafts.find((d) => d.title === '高等数学')!;
    expect(mathDraft.source).toBe('edu');
    expect(mathDraft.startTime).toBe('08:00');
    expect(mathDraft.endTime).toBe('09:40');
    expect(mathDraft.periodRange).toEqual({ start: 1, end: 2 });

    const existing = [
      createQuest({
        title: '高等数学',
        kind: 'daily',
        difficulty: 'B',
        stat: 'INT',
        startTime: '08:00',
        repeatDays: [1],
        activeWeeks: [3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
      }),
    ];
    const marked = markDuplicates(drafts, existing);
    expect(marked.find((d) => d.title === '高等数学')?.matchType).toBe('exact');
    expect(marked.find((d) => d.title === '数据结构实验')?.matchedQuestId).toBeUndefined();
  });

  it('parses WakeUp-compatible DxParseBean JSON payload and custom script output', () => {
    const dxPayload = JSON.stringify({
      errNo: 0,
      data: JSON.stringify([
        {
          courseName: '操作系统',
          classTimeLoc: [
            {
              teacher: '陈老师',
              location: '教三201',
              weekDay: 4,
              weekNums: [1, 2, 3, 4, 5],
              classTimeDailyIdxList: [5, 6],
            },
          ],
        },
      ]),
    });

    const dxRes = parseEduScriptResult(dxPayload);
    expect(dxRes.ok).toBe(true);
    expect(dxRes.adapterId).toBe('dx-compat');
    expect(dxRes.courses).toHaveLength(1);
    expect(dxRes.courses[0]).toMatchObject({
      name: '操作系统',
      day: 4,
      startPeriod: 5,
      endPeriod: 6,
      weeks: [1, 2, 3, 4, 5],
      teacher: '陈老师',
      location: '教三201',
    });

    const wrappedHtml = JSON.stringify({
      ok: true,
      adapterId: 'generic-table',
      url: 'https://jw.test/kb',
      html: '<table><tr><td></td><td>周一</td><td>周二</td><td>周三</td></tr><tr><td>1-2节</td><td>概率论<br/>1-8周</td><td></td><td></td></tr></table>',
    });
    const htmlRes = parseEduScriptResult(wrappedHtml);
    expect(htmlRes.ok).toBe(true);
    expect(htmlRes.sourceUrl).toBe('https://jw.test/kb');
    expect(htmlRes.courses[0].name).toBe('概率论');
  });

  it('validates optional remote HTTPS adapter manifest and resolves adapter by URL pattern', () => {
    const manifest = validateEduManifest({
      version: 2,
      updatedAt: '2026-12-30T00:00:00Z',
      schools: [
        {
          id: 'demo-uni',
          name: '示例大学教务',
          url: 'https://jw.demo.edu.cn/',
          adapterId: 'demo-adapter',
          desktopMode: true,
        },
        {
          id: 'bad-school',
          name: '非法协议',
          url: 'javascript:alert(1)',
          adapterId: 'generic-table',
        },
      ],
      adapters: [
        {
          id: 'demo-adapter',
          name: '示例适配脚本',
          urlPatterns: ['demo.edu.cn'],
          script: 'return [];',
        },
      ],
    });

    expect(manifest.schools).toHaveLength(1);
    expect(manifest.adapters).toHaveLength(1);
    expect(getAllEduAdapters(manifest).map((a) => a.id)).toEqual(['demo-adapter', 'generic-table']);

    const resolved = resolveEduAdapter('auto', 'https://jw.demo.edu.cn/home', manifest);
    expect(resolved.id).toBe('demo-adapter');
    expect(resolved.source).toBe('remote');

    const fallback = resolveEduAdapter('auto', 'https://other.edu.cn/', manifest);
    expect(fallback.id).toBe('generic-table');
  });

  it('does not treat bracketed teacher lines before course title or between courses as courses', () => {
    const html = `
      <table>
        <tr><th>节次</th><th>星期一</th><th>星期二</th><th>星期三</th></tr>
        <tr>
          <td>1-2节</td>
          <td>
            贺福利[副教授]<br/>
            复变函数<br/>
            3-12周<br/>
            C座311
          </td>
          <td>
            王晓丽[教授],董密[教授]<br/>
            1-8周
          </td>
          <td>
            概率论<br/>
            1-8周<br/>
            李明[讲师]<br/>
            线性代数<br/>
            9-16周<br/>
            赵敏[教授]
          </td>
        </tr>
      </table>
    `;
    const res = parseGenericEduHtml(html);
    expect(res.ok).toBe(true);
    expect(res.courses.map((c) => c.name)).toEqual(['复变函数', '概率论', '线性代数']);
    expect(res.courses[0].teacher).toBe('贺福利');
    expect(res.courses[1].teacher).toBe('李明');
    expect(res.courses[2].teacher).toBe('赵敏');
  });

  it('does not treat standalone classrooms or classrooms before course titles as courses', () => {
    const html = `
      <table>
        <tr><th>节次</th><th>星期一</th><th>星期二</th><th>星期三</th></tr>
        <tr>
          <td>1-2节</td>
          <td>
            新校区C座311<br/>
            复变函数<br/>
            3-12周<br/>
            贺福利[副教授]
          </td>
          <td>
            教一105<br/>
            3-12周
          </td>
          <td>
            概率论<br/>
            1-8周<br/>
            A座401(多媒体)<br/>
            线性代数<br/>
            9-16周<br/>
            B-203
          </td>
        </tr>
      </table>
    `;
    const res = parseGenericEduHtml(html);
    expect(res.ok).toBe(true);
    expect(res.courses.map((c) => c.name)).toEqual(['复变函数', '概率论', '线性代数']);
    expect(res.courses[0].location).toBe('新校区C座311');
    expect(res.courses[1].location).toBe('A座401(多媒体)');
    expect(res.courses[2].location).toBe('B-203');
  });
});
