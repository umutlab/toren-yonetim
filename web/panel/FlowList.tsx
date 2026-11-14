import { useState, type DragEvent } from 'react';
import { DndContext, closestCenter, PointerSensor, KeyboardSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, useSortable, verticalListSortingStrategy, sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { DotsSixVertical, ArrowUp, ArrowDown, Play, Alarm, ArrowBendDownRight, WarningCircle, Plus, FileArrowDown } from '@phosphor-icons/react';
import type { Item, ItemType, LiveState, Media } from '../../shared/types';
import { ItemIcon } from '../ui/icons';
import { fmt, itemDuration, NEEDS_MEDIA } from '../lib/format';
import { TYPE_LABEL } from '../../server/policy';
import { btn } from '../ui/kit';

interface Props {
  items: Item[];
  live: LiveState;
  mediaMap: Map<string, Media>;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onGoto: (index: number) => void;
  onMove: (from: number, to: number) => void;
  onAdd: (type: ItemType) => void;
  onDropFiles: (files: File[], target: { at?: number; assignTo?: string }) => void;
}

const ADDABLE: ItemType[] = ['text', 'video', 'audio', 'image', 'anthem', 'silence', 'countdown', 'clock', 'logo', 'camera', 'wait', 'black'];
const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer.types).includes('Files');

export function FlowList({ items, live, mediaMap, selectedId, onSelect, onGoto, onMove, onAdd, onDropFiles }: Props) {
  const editing = live.mode === 'edit';
  const [dropAt, setDropAt] = useState<number | null>(null);
  const [assignId, setAssignId] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));

  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    const from = items.findIndex(i => i.id === e.active.id), to = items.findIndex(i => i.id === e.over!.id);
    if (from >= 0 && to >= 0) onMove(from, to);
  };

  const clear = () => { setDropAt(null); setAssignId(null); };
  const drop = (e: DragEvent, target: { at?: number; assignTo?: string }) => {
    if (!hasFiles(e)) return;
    e.preventDefault(); e.stopPropagation();
    clear();
    onDropFiles(Array.from(e.dataTransfer.files), target);
  };

  return (
    <section aria-label="Tören akışı" className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center justify-between px-4 pb-2 pt-4">
        <h2 className="text-lg font-semibold">Akış <span className="font-govde text-base font-normal text-toz">· {items.length} öğe</span></h2>
        {editing && (
          <div className="relative">
            <button className={btn('quiet', 'min-h-10 px-3')} onClick={() => setAddOpen(o => !o)} aria-expanded={addOpen} aria-haspopup="menu">
              <Plus size={18} /> Öğe ekle
            </button>
            {addOpen && (
              <div role="menu" className="absolute right-0 z-20 mt-2 grid w-64 grid-cols-2 gap-1 rounded-xl border border-cizgi bg-kursu p-2 shadow-2xl" onKeyDown={e => e.key === 'Escape' && setAddOpen(false)}>
                {ADDABLE.map(t => (
                  <button key={t} role="menuitem" className="flex min-h-11 items-center gap-2 rounded-lg px-2 text-left text-sm hover:bg-perde" onClick={() => { onAdd(t); setAddOpen(false); }}>
                    <ItemIcon type={t} className="text-toz" /> {TYPE_LABEL[t]}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <div
        className={`min-h-0 flex-1 overflow-y-auto px-2 pb-4 ${dropAt === items.length ? 'bg-secili/5' : ''}`}
        onDragOver={e => { if (hasFiles(e) && editing) { e.preventDefault(); if (!assignId) setDropAt(items.length); } }}
        onDragLeave={e => { if (e.currentTarget === e.target) clear(); }}
        onDrop={e => (editing ? drop(e, { at: items.length }) : (e.preventDefault(), clear()))}
      >
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={items.map(i => i.id)} strategy={verticalListSortingStrategy}>
            <ol className="flex flex-col gap-1">
              {items.map((item, i) => (
                <Row
                  key={item.id} item={item} index={i} live={live} media={item.mediaId ? mediaMap.get(item.mediaId) : undefined}
                  selected={item.id === selectedId} editing={editing} count={items.length}
                  dropBefore={dropAt === i} assignHover={assignId === item.id}
                  onSelect={() => onSelect(item.id)} onGoto={() => onGoto(i)} onMove={onMove}
                  onFileOver={(e, zone) => {
                    if (!hasFiles(e)) return;
                    e.preventDefault(); e.stopPropagation();
                    if (zone === 'assign') { setAssignId(item.id); setDropAt(null); }
                    else if (editing) { setDropAt(i); setAssignId(null); }
                  }}
                  onFileDrop={(e, zone) => drop(e, zone === 'assign' ? { assignTo: item.id } : { at: i })}
                />
              ))}
            </ol>
          </SortableContext>
        </DndContext>

        <div className={`mt-3 flex flex-col items-center gap-1 rounded-xl border-2 border-dashed px-4 py-6 text-center transition-colors ${dropAt === items.length ? 'border-secili text-isik' : 'border-cizgi/60 text-toz'}`}>
          <FileArrowDown size={28} aria-hidden="true" />
          {editing ? (
            <>
              <p className="font-semibold">Video, ses ya da görsel dosyasını buraya bırakın</p>
              <p className="text-sm">Bir öğenin üstüne bırakırsanız dosya o öğeye atanır. Ses seviyesi otomatik ayarlanır.</p>
            </>
          ) : (
            <p className="text-sm">Canlı modda yalnızca mevcut öğelere dosya atanabilir. Öğe eklemek için Düzenleme moduna geçin.</p>
          )}
        </div>
      </div>
    </section>
  );
}

interface RowProps {
  item: Item; index: number; live: LiveState; media?: Media; selected: boolean; editing: boolean; count: number;
  dropBefore: boolean; assignHover: boolean;
  onSelect: () => void; onGoto: () => void; onMove: (from: number, to: number) => void;
  onFileOver: (e: DragEvent, zone: 'assign' | 'before') => void;
  onFileDrop: (e: DragEvent, zone: 'assign' | 'before') => void;
}

function Row({ item, index, live, media, selected, editing, count, dropBefore, assignHover, onSelect, onGoto, onMove, onFileOver, onFileDrop }: RowProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: item.id, disabled: !editing });
  const isCurrent = live.index === index;
  const isPlaying = isCurrent && live.playing;
  const done = live.index > index;
  const needs = NEEDS_MEDIA[item.type];
  const missing = needs && !media;
  const zoneOf = (e: DragEvent): 'assign' | 'before' => {
    if (!editing) return 'assign';
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    return e.clientY - r.top < r.height * 0.3 ? 'before' : 'assign';
  };

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`relative ${isDragging ? 'z-10 opacity-80' : ''}`}
      onDragOver={e => onFileOver(e, zoneOf(e))}
      onDrop={e => onFileDrop(e, zoneOf(e))}
    >
      {dropBefore && <div className="absolute -top-1 left-2 right-2 h-0.5 rounded bg-secili" aria-hidden="true" />}
      <div
        className={`group flex min-h-14 items-center gap-2 rounded-lg border px-2 py-1.5 transition-colors duration-150
          ${assignHover ? 'border-secili bg-secili/15' : selected ? 'border-secili/70 bg-perde' : isCurrent ? 'border-yayin/50 bg-yayin/10' : 'border-transparent hover:bg-perde/60'}`}
      >
        {editing ? (
          <button {...attributes} {...listeners} className="flex h-11 w-7 shrink-0 cursor-grab items-center justify-center rounded text-toz hover:text-isik active:cursor-grabbing" aria-label={`${item.title} öğesini sürükle`}>
            <DotsSixVertical size={20} />
          </button>
        ) : (
          <span className={`sayac w-7 shrink-0 text-center text-sm ${isPlaying ? 'text-yayin' : 'text-toz'}`}>{index + 1}</span>
        )}

        <button onClick={onSelect} onDoubleClick={onGoto} className="flex min-w-0 flex-1 items-center gap-3 text-left" aria-current={isCurrent ? 'true' : undefined}
          aria-label={`${index + 1}. ${item.title}, ${TYPE_LABEL[item.type]}${missing ? ', dosya bekleniyor' : ''}${isPlaying ? ', yayında' : ''}. Ayarlar için seçin, başlatmak için çift tıklayın.`}>
          <span className={`relative flex h-10 w-14 shrink-0 items-center justify-center overflow-hidden rounded-md bg-black ${done ? 'opacity-50' : ''}`}>
            {media?.thumb ? <img src={`/media/${media.thumb}`} alt="" className="h-full w-full object-cover" /> : <ItemIcon type={item.type} className="text-toz" />}
            {isPlaying && <span className="absolute inset-0 ring-2 ring-inset ring-yayin" aria-hidden="true" />}
          </span>
          <span className="min-w-0 flex-1">
            <span className={`block truncate font-semibold ${done ? 'text-toz' : ''}`}>{item.title}</span>
            <span className="flex items-center gap-2 text-[13px] text-toz">
              <span className="truncate">{item.subtitle || TYPE_LABEL[item.type]}</span>
              {missing && <span className="inline-flex shrink-0 items-center gap-1 text-amber"><WarningCircle size={14} weight="fill" aria-hidden="true" />Dosya bekleniyor</span>}
              {media?.status === 'analyzing' && <span className="shrink-0 text-secili">Analiz ediliyor…</span>}
              {media?.status === 'converting' && <span className="sayac shrink-0 text-secili">Dönüştürülüyor %{Math.round((media.progress ?? 0) * 100)}</span>}
              {media?.status === 'error' && !media.durationSec && <span className="shrink-0 text-tehlike">Dosya açılamadı</span>}
            </span>
          </span>
          <span className="flex shrink-0 flex-col items-end gap-0.5 text-[13px] text-toz">
            <span className="sayac">{fmt(itemDuration(item, media))}</span>
            <span className="flex gap-1">
              {item.trigger && <span className="inline-flex items-center gap-0.5 text-amber" title="Saatli başlar"><Alarm size={14} aria-hidden="true" />{item.trigger.time}</span>}
              {item.autoNext && <ArrowBendDownRight size={14} aria-label="Bitince sonrakine geçer" />}
            </span>
          </span>
        </button>

        {editing ? (
          <span className="flex shrink-0 flex-col opacity-60 group-hover:opacity-100 group-focus-within:opacity-100">
            <button className="flex h-6 w-8 items-center justify-center rounded hover:bg-perde disabled:opacity-30" disabled={index === 0} onClick={() => onMove(index, index - 1)} aria-label={`${item.title} yukarı taşı`}><ArrowUp size={14} /></button>
            <button className="flex h-6 w-8 items-center justify-center rounded hover:bg-perde disabled:opacity-30" disabled={index === count - 1} onClick={() => onMove(index, index + 1)} aria-label={`${item.title} aşağı taşı`}><ArrowDown size={14} /></button>
          </span>
        ) : (
          <button className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-toz hover:bg-perde hover:text-yayin" onClick={onGoto} aria-label={`${item.title} öğesini şimdi başlat`}>
            <Play size={18} weight="fill" />
          </button>
        )}
      </div>
    </li>
  );
}
