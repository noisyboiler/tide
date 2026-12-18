import { useCallback, useEffect, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { api, errMsg, Wave } from "../lib/api";
import { WaveCard } from "../components/WaveCard";
import { Composer } from "../components/Composer";
import { TideLoader } from "../components/TideLoader";
import { PageHeader } from "../components/PageHeader";

interface ThreadData {
  wave: Wave;
  ancestors: Wave[];
  replies: Wave[];
}

export default function Thread() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const wantsReply = (location.state as { reply?: boolean } | null)?.reply === true;
  const wantsPhoto = (location.state as { photo?: boolean } | null)?.photo === true;
  const [data, setData] = useState<ThreadData | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    api<ThreadData>(`/waves/${id}`).then(setData).catch((e) => setError(errMsg(e)));
  }, [id]);

  useEffect(() => {
    setData(null);
    setError("");
    load();
  }, [load]);

  return (
    <div data-testid="thread-page">
      <PageHeader title="Wave" />
      {error && <p className="p-10 text-center text-[#8BA2B9]" data-testid="thread-error">{error}</p>}
      {!data && !error && <TideLoader label="Following the current" />}
      {data && (
        <>
          {data.ancestors.map((w) => <WaveCard key={w.wave_id} wave={w} onDeleted={load} />)}
          <WaveCard key={data.wave.wave_id + data.wave.echo_count} wave={data.wave} large onDeleted={() => navigate("/home")} />
          <Composer key={id} parentId={id} autoFocus={wantsReply} pickPhoto={wantsPhoto} placeholder={`Echo back to @${data.wave.author.handle}`} onPosted={load} testPrefix="reply" />
          <div data-testid="thread-replies">
            {data.replies.length === 0 && <p className="px-6 py-10 text-center text-sm text-[#577390]">No echoes yet. Start the conversation.</p>}
            {data.replies.map((w) => <WaveCard key={w.wave_id} wave={w} onDeleted={load} />)}
          </div>
        </>
      )}
    </div>
  );
}
