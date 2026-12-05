import { TestBed } from '@angular/core/testing';
import { App } from './app';

describe('App (STATO)', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('renders toolbar, canvas, and simulation panel', () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('app-toolbar')).toBeTruthy();
    expect(el.querySelector('app-canvas')).toBeTruthy();
    expect(el.querySelector('app-simulation-panel')).toBeTruthy();
  });
});
