import { getSupabaseAdmin } from '@arab-gd/shared';

import {videoDate,videoSource} from '../../sdl/src/lib/video-date';
import {dateKey,saveMedia,withDates} from '../../sdl/src/lib/media-data';

const retryAfter = new Map<string, number>();
export async function syncVideoDates() {
  const admin = getSupabaseAdmin();
  const { data, error } = await admin.from('gd_records').select('id,video_url')
    .eq('list_id','syrian').eq('status','approved').eq('is_private',false)
    .order('created_at',{ascending:false});
  if(error)throw error;
  let attempts=0;
  for(const record of await withDates(data||[])){
    if(record.video_uploaded_at||record.sort_date||!videoSource(record.video_url))continue;
    const key=dateKey('video_date',record.id,record.video_url);
    if((retryAfter.get(key)||0)>Date.now())continue;
    if(++attempts>12)break;
    const date=await videoDate(record.video_url).catch(()=>undefined);
    if(date)await saveMedia('video_date',key,date);
    else retryAfter.set(key,Date.now()+86400000);
  }
}
