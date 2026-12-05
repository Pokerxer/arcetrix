import { configureStore, createSlice } from "@reduxjs/toolkit";

const graphicsSlice = createSlice({
  name: "graphics",
  initialState: { paused: false },
  reducers: { toggleMotion(state) { state.paused = !state.paused; } },
});

export const { toggleMotion } = graphicsSlice.actions;
export const makeStore = () => configureStore({ reducer: { graphics: graphicsSlice.reducer } });
export type AppStore = ReturnType<typeof makeStore>;
export type RootState = ReturnType<AppStore["getState"]>;
