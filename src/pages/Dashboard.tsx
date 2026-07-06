import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import PageShell from '@/components/layout/PageShell';
import { 
  ClipboardList, 
  BookOpen, 
  MessageCircle, 
  TrendingUp, 
  Brain,
  ArrowRight
} from 'lucide-react';

interface DashboardStats {
  lastPhq9Score: number | null;
  lastPhq9Severity: string | null;
  lastGad7Score: number | null;
  lastGad7Severity: string | null;
  journalCount: number;
  lastRiskLevel: string | null;
  weeklyCheckIns: number;
  averageWellness: number;
  currentStreak: number;
  longestStreak: number;
  weeklyCheckInDays: boolean[];
}

export default function Dashboard() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [stats, setStats] = useState<DashboardStats>({
    lastPhq9Score: null,
    lastPhq9Severity: null,
    lastGad7Score: null,
    lastGad7Severity: null,
    journalCount: 0,
    lastRiskLevel: null,
    weeklyCheckIns: 0,
    averageWellness: 0,
    currentStreak: 0,
    longestStreak: 0,
    weeklyCheckInDays: [false, false, false, false, false, false, false]
  });

  useEffect(() => {
    if (!loading && !user) {
      navigate('/auth');
    }
  }, [user, loading, navigate]);

  useEffect(() => {
    const fetchStats = async () => {
      if (!user) return;

      const { data: phq9Data } = await supabase
        .from('assessments')
        .select('total_score, severity')
        .eq('user_id', user.id)
        .eq('assessment_type', 'PHQ-9')
        .order('completed_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      const { data: gad7Data } = await supabase
        .from('assessments')
        .select('total_score, severity')
        .eq('user_id', user.id)
        .eq('assessment_type', 'GAD-7')
        .order('completed_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      const { count: journalCount } = await supabase
        .from('journal_entries')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', user.id);

      const phqScore = phq9Data?.total_score ?? 0;
      const gadScore = gad7Data?.total_score ?? 0;
      const maxScore = 27 + 21; 
      const avgWellness = Math.max(0, 100 - ((phqScore + gadScore) / maxScore) * 100);

      const mockWeeklyCheckInDays = [true, false, true, true, false, false, false];

      setStats({
        lastPhq9Score: phq9Data?.total_score ?? null,
        lastPhq9Severity: phq9Data?.severity ?? null,
        lastGad7Score: gad7Data?.total_score ?? null,
        lastGad7Severity: gad7Data?.severity ?? null,
        journalCount: journalCount ?? 0,
        lastRiskLevel: null,
        weeklyCheckIns: mockWeeklyCheckInDays.filter(Boolean).length,
        averageWellness: Math.round(avgWellness),
        currentStreak: 3,
        longestStreak: 5,
        weeklyCheckInDays: mockWeeklyCheckInDays
      });
    };

    if (user) {
      fetchStats();
    }
  }, [user]);

  if (loading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="animate-pulse text-muted-foreground flex flex-col items-center gap-4">
          <Brain className="h-8 w-8 text-primary animate-bounce" />
          <span className="font-medium text-sm tracking-widest uppercase">Loading...</span>
        </div>
      </div>
    );
  }

  const userName = user.user_metadata?.full_name || user.email?.split('@')[0] || 'Elias';

  return (
    <PageShell maxWidth="xl">
      <div className="max-w-[1280px] mx-auto py-8">
        <section className="mb-10 animate-fade-in-up">
          <h1 className="text-4xl md:text-5xl font-display font-bold text-foreground mb-3 tracking-tight">
            Good morning, <span>{userName}</span> ☀️
          </h1>
          <p className="text-lg text-muted-foreground max-w-2xl leading-relaxed">
            Your overall wellness score is <strong className="text-foreground">{stats.averageWellness}/100</strong> today. Let&apos;s maintain this peaceful momentum.
          </p>
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-8 flex flex-col gap-8">
            
            {/* Pastel Highlight Tiles (Lime & Lilac inspired by reference) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div className="rounded-3xl p-6 bg-primary text-primary-foreground shadow-[var(--shadow-elevated)] flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold uppercase tracking-widest opacity-80 mb-1">Check-in Streak</p>
                  <p className="text-3xl font-display font-bold">{stats.currentStreak} days</p>
                  <p className="text-xs opacity-75 mt-1">Longest: {stats.longestStreak} days</p>
                </div>
                <div className="w-12 h-12 rounded-2xl bg-foreground/10 flex items-center justify-center">
                  <TrendingUp className="h-6 w-6 text-foreground" />
                </div>
              </div>

              <div className="rounded-3xl p-6 bg-secondary text-secondary-foreground shadow-[var(--shadow-elevated)] flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold uppercase tracking-widest opacity-80 mb-1">Wellness Score</p>
                  <p className="text-3xl font-display font-bold">{stats.averageWellness}/100</p>
                  <p className="text-xs opacity-75 mt-1">{stats.journalCount} journal reflections</p>
                </div>
                <div className="w-12 h-12 rounded-2xl bg-foreground/10 flex items-center justify-center">
                  <Brain className="h-6 w-6 text-foreground" />
                </div>
              </div>
            </div>

            {/* Mood Equilibrium Graph */}
            <div className="premium-card p-10 relative overflow-hidden flex flex-col justify-between min-h-[360px]">
              <div className="relative z-10">
                <span className="px-4 py-1.5 bg-wellness-calm rounded-full text-xs font-bold uppercase tracking-widest text-foreground mb-5 inline-block border border-border">
                  EMOTIONAL CHECK-INS
                </span>
                <h3 className="text-3xl font-display font-bold text-foreground mb-3">Mood Equilibrium</h3>
                <p className="text-base text-muted-foreground max-w-md leading-relaxed">
                  You&apos;ve maintained a calm state for <strong className="text-foreground">{stats.currentStreak}</strong> consecutive check-ins. Your weekly rhythm shows steady balance.
                </p>
              </div>
              
              <div className="relative h-44 w-full mt-8 z-10">
                <div className="absolute bottom-0 left-0 w-full flex items-end justify-between px-2 gap-4">
                  {stats.weeklyCheckInDays.map((checked, i) => (
                    <div key={i} className={`w-full max-w-[3rem] bg-muted rounded-t-2xl relative ${checked ? 'h-[140px]' : 'h-[60px]'} border border-border/50 border-b-0`}>
                      <motion.div 
                        initial={{ height: 0 }}
                        animate={{ height: checked ? '80%' : '30%' }}
                        transition={{ delay: i * 0.1, duration: 0.8, ease: "easeOut" }}
                        className={`absolute bottom-0 w-full rounded-t-2xl ${checked ? 'bg-wellness-gradient' : 'bg-secondary/60'} shadow-[var(--shadow-subtle)]`} 
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Action Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div 
                className="premium-card p-8 group cursor-pointer"
                onClick={() => navigate('/assessments')}
              >
                <div className="flex justify-between items-start mb-6">
                  <div className="w-14 h-14 rounded-2xl bg-primary/30 flex items-center justify-center border border-primary/40 group-hover:scale-110 transition-transform duration-300">
                    <ClipboardList className="text-foreground h-7 w-7" />
                  </div>
                  <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground bg-muted px-2.5 py-1 rounded-full">2 MIN</span>
                </div>
                <h4 className="text-2xl font-display font-semibold mb-3 text-foreground">Self Assessment</h4>
                <p className="text-sm text-muted-foreground leading-relaxed">A guided PHQ-9 &amp; GAD-7 wellness check-in to reflect on your current state.</p>
                <button className="mt-8 flex items-center gap-2 text-foreground font-bold group-hover:gap-4 transition-all">
                  Start Now <ArrowRight className="h-4 w-4" />
                </button>
              </div>
              
              <div 
                className="premium-card p-8 group cursor-pointer"
                onClick={() => navigate('/journal')}
              >
                <div className="flex justify-between items-start mb-6">
                  <div className="w-14 h-14 rounded-2xl bg-secondary/60 flex items-center justify-center border border-secondary group-hover:scale-110 transition-transform duration-300">
                    <BookOpen className="text-foreground h-7 w-7" />
                  </div>
                  <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground bg-muted px-2.5 py-1 rounded-full">NEW LOG</span>
                </div>
                <h4 className="text-2xl font-display font-semibold mb-3 text-foreground">Daily Journal</h4>
                <p className="text-sm text-muted-foreground leading-relaxed">Record your daily reflections and track emotional sentiment over time.</p>
                <button className="mt-8 flex items-center gap-2 text-foreground font-bold group-hover:gap-4 transition-all">
                  Write Entry <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          <div className="lg:col-span-4 flex flex-col gap-6">
            
            {/* Featured Insight */}
            <div className="premium-card p-8 flex flex-col">
              <h4 className="text-xl font-display font-semibold mb-6 flex items-center gap-2 text-foreground">
                <Brain className="text-foreground h-5 w-5" />
                Calm the Racing Mind
              </h4>
              <div className="rounded-3xl overflow-hidden mb-6 h-48 border border-border bg-secondary/40">
                <img 
                  alt="Meditation scene" 
                  className="w-full h-full object-cover transition-transform duration-700 hover:scale-105" 
                  src="https://lh3.googleusercontent.com/aida-public/AB6AXuCDdRSZivtdjZlWreEz7YmzExE5a84gj958TRTlY3Wogi1Uiul0Hv9YlI-CMoHYksJzq_XUCDa-EEGgllBlx908Rl0GdUVQsDllPXW-M_-jLSkY3lsTCucTOSE9jXy33v_i1EfXgQDX-x3RzT7Wmj4a_x4VZ2CLzEHY87ZucBvBylKmY4osTN4St4MsSRSbcgk0oWag1u6lqRGUn-l5Q2yZarSXH2BSdmAYzv8ANPVc5EysIDLCAHxElbHhE6rHEopFo85vTO9q2XIe"
                />
              </div>
              <p className="text-base font-medium text-foreground mb-8 leading-relaxed italic">
                &ldquo;The space between stimulus and response is where our greatest growth resides.&rdquo;
              </p>
              <div className="mt-auto flex items-center gap-4 p-5 bg-wellness-calm rounded-2xl border border-border">
                <div className="w-12 h-12 rounded-full bg-card flex items-center justify-center shrink-0 border border-border">
                  <TrendingUp className="text-foreground h-5 w-5" />
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-foreground/70 mb-1">TIP OF THE DAY</p>
                  <p className="text-sm text-muted-foreground leading-snug">Try the &apos;4-7-8&apos; breathing method before your next study session.</p>
                </div>
              </div>
            </div>

            {/* Chatbot CTA (Lime-to-Lilac gradient button style) */}
            <button
              type="button"
              className="w-full text-left rounded-3xl p-8 flex items-center justify-between cursor-pointer bg-wellness-gradient text-foreground shadow-[var(--shadow-elevated)] hover:shadow-[var(--shadow-float)] hover:-translate-y-1 transition-all duration-300"
              onClick={() => navigate('/chat')}
            >
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-foreground/70 mb-2">AI COMPANION</p>
                <h5 className="text-2xl font-display font-semibold">Chat with MindMate</h5>
              </div>
              <div className="w-14 h-14 rounded-full bg-card/60 flex items-center justify-center backdrop-blur-md border border-foreground/10">
                <MessageCircle className="text-foreground h-7 w-7" />
              </div>
            </button>

          </div>
        </div>
      </div>
    </PageShell>
  );
}
