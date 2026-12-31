
import { T } from "@/components/Language";
import GovernorateIcon from '@/components/GovernorateIcon';
import type { CSSProperties } from 'react';

type Card = {
  logo: string;
  level?: boolean;
  title: string;
  portrait?: string;
  rank: string;
  subtitle: string;
  section: string;
  stats: [string, string][];
  rows: { label: string; value: string; image?: string }[];
};

const gold = '#e0c387';
const row: CSSProperties = { display: 'flex', alignItems: 'center' };
const column: CSSProperties = { display: 'flex', flexDirection: 'column' };
const fill: CSSProperties = { position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' };
const clip: CSSProperties = { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' };

export function ShareCard({ logo, level, title, portrait, rank, subtitle, section, stats, rows }: Card) {
  return (
    <div style={{ ...row, width: 1200, height: 630, background: 'linear-gradient(115deg, #084740, #001c1b 55%, #001312)', color: '#fffaf0', fontFamily: 'Lexend Deca, Noto Sans Arabic', fontWeight: 700 }}>
      <div style={{ ...column, width: 550, height: 630, padding: '44px 0 48px 48px', justifyContent: 'space-between' }}>
        <div style={{ ...row, fontFamily: 'Hayyakum Allah, Lexend Deca', fontWeight: 400, fontSize: 42, gap: 12, color: '#ffffff' }}>
          <img src={logo} alt="" style={{ width: 48, height: 48, objectFit: 'contain' }} />
          <T text="Syrian Demon List"/> </div>
        <div style={{ ...column, gap: 8 }}>
          <div style={{ ...row, width: 490, height: 183, position: 'relative' }}>
            <div style={{ ...row, overflow: 'hidden', position: 'relative', width: level ? 476 : 176, height: 176, borderRadius: level ? 26 : 88, border: '4px solid #b9a779', justifyContent: 'center', fontSize: 86, background: '#12554e' }}>
              {portrait ? <img src={portrait} alt="" style={fill} /> : title.slice(0, 1)}
            </div>
            <div style={{ ...row, position: 'absolute', left: level ? 16 : 204, bottom: level ? 18 : 57, fontSize: 40, background: gold, color: '#002623', padding: '5px 20px', borderRadius: 16 }}>{rank}</div>
          </div>
          <div style={{ ...row, ...clip, width: 482, fontSize: title.length > 15 ? 38 : title.length > 10 ? 50 : 64 }}>{title}</div>
          <div style={{ ...row, ...clip, width: 482, fontSize: 31, color: '#b7d6cb' }}>{!level && <GovernorateIcon name={subtitle} size={36} />}{subtitle}</div>
        </div>
        <div style={{ ...row, width: 480, justifyContent: 'space-between', paddingTop: 21, borderTop: '2px solid #46706a' }}>
          {stats.map(([value, label]) => (
            <div key={label} style={{ ...column, gap: 4 }}>
              <div style={{ ...row, fontSize: value.length > 7 ? 30 : 36 }}>{value}</div>
              <div style={{ ...row, color: gold, fontSize: 24 }}>{label}</div>
            </div>
          ))}
        </div>
      </div>
      <div style={{ ...column, width: 650, padding: '0 44px 0 18px', gap: 15 }}>
        <div style={{ ...row, fontSize: 36, marginBottom: 6 }}>{section}</div>
        {!rows.length && <div style={{ ...row, color: '#b7d6cb', fontSize: 29 }}><T text="No completions yet"/></div>}
        {rows.map(({ value, label, image }, index) => (
          <div key={index} style={{ ...row, position: 'relative', width: 588, height: 106, borderRadius: 20, overflow: 'hidden', background: 'linear-gradient(110deg, #164b45, #092c2b)', padding: '0 22px', gap: 18 }}>
            {!level && image && <img src={image} alt="" style={fill} />}
            {!level && <div style={{ ...row, ...fill, background: 'linear-gradient(90deg, rgba(0,14,14,.95), rgba(0,14,14,.73) 64%, rgba(0,14,14,.18))' }} />}
            {level ? (
              <div style={{ ...row, position: 'relative', width: 68, height: 68, borderRadius: 34, overflow: 'hidden', justifyContent: 'center', background: '#286760', fontSize: 32 }}>
                {image ? <img src={image} alt="" style={fill} /> : label.slice(0, 1)}
              </div>
            ) : <div style={{ ...row, position: 'relative', zIndex: 1, color: gold, fontSize: 34 }}>{value}</div>}
            <div style={{ ...row, ...clip, position: 'relative', zIndex: 1, flex: 1, fontSize: label.length > 18 ? 28 : 36 }}>{label}</div>
            {level && <div style={{ ...row, color: gold, fontSize: 36 }}>{value}</div>}
          </div>
        ))}
      </div>
    </div>
  );
}
